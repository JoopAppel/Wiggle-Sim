import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const DEG2RAD = Math.PI / 180;

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Unconditionally stable sub-stepped implicit Euler 3D spring-damper.
 */
class SpringVec3 {
  constructor(stiffness, damping) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
  }

  reset(v) {
    this.pos.copy(v);
    this.vel.set(0, 0, 0);
  }

  step(goal, dt) {
    const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);
    const substeps = 4;
    const h = clampedDt / substeps;
    const k = this.stiffness;
    const c = this.damping;
    const denom = 1 + h * c + h * h * k;

    for (let s = 0; s < substeps; s++) {
      const dx = goal.x - this.pos.x;
      const dy = goal.y - this.pos.y;
      const dz = goal.z - this.pos.z;

      this.vel.x = (this.vel.x + h * k * dx) / denom;
      this.vel.y = (this.vel.y + h * k * dy) / denom;
      this.vel.z = (this.vel.z + h * k * dz) / denom;

      this.pos.x += h * this.vel.x;
      this.pos.y += h * this.vel.y;
      this.pos.z += h * this.vel.z;
    }
  }
}

/**
 * Enhances a material with parabolic elastic body bend (shared across depth pre-pass & color pass)
 * plus optional luminous Fresnel ghost rim glow for the trailing Muscles & Skeleton layers.
 */
function enhanceLayerMaterial(material, uniforms, fresnelColorHex = null) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBend = uniforms.uBend;
    shader.uniforms.uGhostGlow = uniforms.uGhostGlow;
    if (fresnelColorHex) {
      shader.uniforms.uFresnelColor = { value: new THREE.Color(fresnelColorHex) };
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uBend;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float ny = clamp(transformed.y / 1.95, -1.0, 1.0);
        float arc = ny * ny;
        transformed.x += uBend.x * arc;
        transformed.z += uBend.y * arc;`
      );

    if (fresnelColorHex) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uGhostGlow;
          uniform vec3 uFresnelColor;`
        )
        .replace(
          '#include <dithering_fragment>',
          `vec3 vDir = normalize(vViewPosition);
          float fres = pow(1.0 - clamp(abs(dot(normalize(normal), vDir)), 0.0, 1.0), 2.2);
          gl_FragColor.rgb += uFresnelColor * fres * (0.45 + 0.65 * uGhostGlow);
          #include <dithering_fragment>`
        );
    }
  };
  material.customProgramCacheKey = () =>
    fresnelColorHex ? `anatomy-ghost-${fresnelColorHex}` : 'anatomy-bend-only';
}

/**
 * Creates a clean two-pass ghost group (depth pre-pass + translucent shaded pass) so
 * transparent trailing anatomy layers never show messy self-overlapping backfaces.
 */
function createGhostLayerGroup(sourceMesh, colorMaterial, uniforms, baseRenderOrder) {
  const holder = new THREE.Group();

  const depthMat = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
  });
  enhanceLayerMaterial(depthMat, uniforms, null);

  const depthMesh = new THREE.Mesh(sourceMesh.geometry, depthMat);
  depthMesh.frustumCulled = false;
  depthMesh.renderOrder = baseRenderOrder;

  const visualMesh = new THREE.Mesh(sourceMesh.geometry, colorMaterial);
  visualMesh.frustumCulled = false;
  visualMesh.renderOrder = baseRenderOrder + 1;

  holder.add(depthMesh);
  holder.add(visualMesh);
  return { holder, depthMesh, visualMesh };
}

/**
 * Loads the 3 aligned anatomical layers (Skin, Muscles, Skeleton) from models/anatomy-layers.glb
 * and creates an interactive ghost-trail actor:
 *   - At rest: ONLY clean sculpted Skin is visible
 *   - On motion: Crimson Muscles trail behind Skin, and luminous Skeleton trails behind Muscles!
 */
export async function loadAnatomyGhostActor(url, camera) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Kon anatomiemodel niet laden (${res.status}): ${url}`);
  }
  const ab = await res.arrayBuffer();

  const gltfLoader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => {
    gltfLoader.parse(ab, '', resolve, reject);
  });

  let skinSrc = null;
  let musclesSrc = null;
  let skeletonSrc = null;

  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const n = obj.name.toLowerCase();
    if (n.includes('skin')) skinSrc = obj;
    else if (n.includes('muscle')) musclesSrc = obj;
    else if (n.includes('skeleton')) skeletonSrc = obj;
  });

  if (!skinSrc || !musclesSrc || !skeletonSrc) {
    throw new Error('Kon Skin, Muscles en Skeleton lagen niet vinden in anatomy-layers.glb');
  }

  // Per-layer shader uniforms
  const skinUniforms = {
    uBend: { value: new THREE.Vector2(0, 0) },
    uGhostGlow: { value: 0 },
  };
  const musclesUniforms = {
    uBend: { value: new THREE.Vector2(0, 0) },
    uGhostGlow: { value: 0 },
  };
  const skeletonUniforms = {
    uBend: { value: new THREE.Vector2(0, 0) },
    uGhostGlow: { value: 0 },
  };

  // Layer 0: Skin — sleek solid satin alabaster-skin sculpture
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6c8b5'),
    roughness: 0.34,
    metalness: 0.05,
    clearcoat: 0.24,
    clearcoatRoughness: 0.28,
    reflectivity: 0.85,
    envMapIntensity: 0.55,
    sheen: 0.35,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#ffe0cc'),
  });
  enhanceLayerMaterial(skinMat, skinUniforms, null);

  const skinMesh = new THREE.Mesh(skinSrc.geometry, skinMat);
  skinMesh.frustumCulled = false;
  skinMesh.renderOrder = 10;

  const skinCarrier = new THREE.Group();
  skinCarrier.add(skinMesh);

  // Layer 1: Muscles — glowing translucent anatomical crimson écorché ghost
  const musclesMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c91c2e'),
    roughness: 0.28,
    metalness: 0.12,
    clearcoat: 0.48,
    clearcoatRoughness: 0.2,
    reflectivity: 0.9,
    envMapIntensity: 0.65,
    emissive: new THREE.Color('#7a0c1c'),
    emissiveIntensity: 0.38,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
  });
  enhanceLayerMaterial(musclesMat, musclesUniforms, '#ff3d5a');

  const musclesLayer = createGhostLayerGroup(musclesSrc, musclesMat, musclesUniforms, 11);
  const musclesCarrier = new THREE.Group();
  musclesCarrier.add(musclesLayer.holder);
  musclesCarrier.visible = false;

  // Layer 2: Skeleton — luminous ethereal ivory-cyan X-ray bone ghost
  const skeletonMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef6ff'),
    roughness: 0.26,
    metalness: 0.14,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
    reflectivity: 0.9,
    envMapIntensity: 0.72,
    emissive: new THREE.Color('#3ecbff'),
    emissiveIntensity: 0.34,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthFunc: THREE.LessEqualDepth,
  });
  enhanceLayerMaterial(skeletonMat, skeletonUniforms, '#8cebff');

  const skeletonLayer = createGhostLayerGroup(skeletonSrc, skeletonMat, skeletonUniforms, 13);
  const skeletonCarrier = new THREE.Group();
  skeletonCarrier.add(skeletonLayer.holder);
  skeletonCarrier.visible = false;

  const rootGroup = new THREE.Group();
  rootGroup.add(skinCarrier);
  rootGroup.add(musclesCarrier);
  rootGroup.add(skeletonCarrier);

  // Staggered spring-damper hierarchy:
  // Skin leads swiftly -> Muscles trail behind -> Skeleton trails deepest!
  const targetLocalPos = new THREE.Vector3();
  const skinPos = new THREE.Vector3();
  const prevSkinPos = new THREE.Vector3();
  const skinVel = new THREE.Vector3();

  const musclesSpring = new SpringVec3(145, 14.0);
  const skeletonSpring = new SpringVec3(74, 10.0);

  // Elastic tilt/bend springs for subtle organic sway on each layer
  const skinTilt = new THREE.Vector2();
  const musclesTilt = new THREE.Vector2();
  const skeletonTilt = new THREE.Vector2();

  const invRootMat = new THREE.Matrix4();
  const camForward = new THREE.Vector3();
  const localCamBack = new THREE.Vector3();
  const musclesGoal = new THREE.Vector3();
  const skeletonGoal = new THREE.Vector3();
  const rotMat = new THREE.Matrix3();

  const orientLayer = (carrier, tiltVec) => {
    carrier.lookAt(camera.position);
    carrier.rotateX(-8 * DEG2RAD);
    carrier.rotateZ(THREE.MathUtils.clamp(-tiltVec.x * 0.042, -0.34, 0.34));
    carrier.rotateX(THREE.MathUtils.clamp(tiltVec.y * 0.026, -0.22, 0.22));
  };

  return {
    group: rootGroup,

    setResponsiveScale(aspect) {
      const s = aspect < 0.72 ? 1.04 * (aspect / 0.72) : 1.04;
      rootGroup.scale.setScalar(Math.max(0.58, s));
    },

    placeAtWorldCenter(worldCenter) {
      rootGroup.updateMatrixWorld(true);
      invRootMat.copy(rootGroup.matrixWorld).invert();
      targetLocalPos.copy(worldCenter).applyMatrix4(invRootMat);

      skinPos.copy(targetLocalPos);
      prevSkinPos.copy(targetLocalPos);
      skinVel.set(0, 0, 0);
      skinCarrier.position.copy(skinPos);

      musclesSpring.reset(skinPos);
      skeletonSpring.reset(skinPos);
      musclesCarrier.position.copy(skinPos);
      skeletonCarrier.position.copy(skinPos);

      skinTilt.set(0, 0);
      musclesTilt.set(0, 0);
      skeletonTilt.set(0, 0);
      skinUniforms.uBend.value.set(0, 0);
      musclesUniforms.uBend.value.set(0, 0);
      skeletonUniforms.uBend.value.set(0, 0);

      orientLayer(skinCarrier, skinTilt);
      orientLayer(musclesCarrier, musclesTilt);
      orientLayer(skeletonCarrier, skeletonTilt);

      musclesMat.opacity = 0;
      skeletonMat.opacity = 0;
      musclesCarrier.visible = false;
      skeletonCarrier.visible = false;
    },

    setTargetWorld(worldPos) {
      rootGroup.updateMatrixWorld(true);
      invRootMat.copy(rootGroup.matrixWorld).invert();
      targetLocalPos.copy(worldPos).applyMatrix4(invRootMat);
    },

    giveEntranceImpulse() {
      // Teasing 1-second ghost reveal right when selected, then settles cleanly back into pure Skin!
      musclesSpring.vel.set(-3.4, 0.4, 0);
      skeletonSpring.vel.set(-5.6, 0.6, 0);
    },

    update(dt) {
      const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);

      // 1. Skin smoothly leads cursor
      prevSkinPos.copy(skinPos);
      skinPos.lerp(targetLocalPos, Math.min(18 * clampedDt, 1));
      skinVel.subVectors(skinPos, prevSkinPos).divideScalar(clampedDt);
      skinCarrier.position.copy(skinPos);

      // 2. Step Muscles & Skeleton springs chasing Skin
      musclesSpring.step(skinPos, clampedDt);
      skeletonSpring.step(skinPos, clampedDt);

      // Slight clean depth stagger backward along camera view ray so layers never z-fight
      camera.getWorldDirection(camForward);
      rotMat.setFromMatrix4(rootGroup.matrixWorld).invert();
      localCamBack.copy(camForward).applyMatrix3(rotMat).normalize();

      const sepM = musclesSpring.pos.distanceTo(skinPos);
      const sepS = skeletonSpring.pos.distanceTo(skinPos);

      // Compute velocity/separation-driven ghost opacity (0 when still -> vivid ghost trail when moving!)
      const muscleAlpha = smoothstep(0.025, 0.38, sepM) * 0.88;
      const skeletonAlpha = smoothstep(0.04, 0.58, sepS) * 0.84;

      // Subtle Z-depth push only while visible so layers stack crisply Skin -> Muscles -> Skeleton
      musclesGoal.copy(musclesSpring.pos).addScaledVector(localCamBack, 0.08 * (muscleAlpha / 0.88));
      skeletonGoal.copy(skeletonSpring.pos).addScaledVector(localCamBack, 0.17 * (skeletonAlpha / 0.84));
      musclesCarrier.position.copy(musclesGoal);
      skeletonCarrier.position.copy(skeletonGoal);

      // 3. Smooth reactive lean & elastic vertex bend per layer
      const tiltAlphaS = Math.min(10 * clampedDt, 1);
      const tiltAlphaM = Math.min(7.5 * clampedDt, 1);
      const tiltAlphaK = Math.min(5.5 * clampedDt, 1);

      skinTilt.x += (skinVel.x - skinTilt.x) * tiltAlphaS;
      skinTilt.y += (skinVel.y - skinTilt.y) * tiltAlphaS;
      musclesTilt.x += (musclesSpring.vel.x - musclesTilt.x) * tiltAlphaM;
      musclesTilt.y += (musclesSpring.vel.y - musclesTilt.y) * tiltAlphaM;
      skeletonTilt.x += (skeletonSpring.vel.x - skeletonTilt.x) * tiltAlphaK;
      skeletonTilt.y += (skeletonSpring.vel.y - skeletonTilt.y) * tiltAlphaK;

      orientLayer(skinCarrier, skinTilt);
      orientLayer(musclesCarrier, musclesTilt);
      orientLayer(skeletonCarrier, skeletonTilt);

      // Elastic parabolic bend in local shader space
      skinUniforms.uBend.value.set(
        THREE.MathUtils.clamp(-skinTilt.x * 0.018, -0.24, 0.24),
        THREE.MathUtils.clamp(skinTilt.y * 0.012, -0.16, 0.16)
      );
      musclesUniforms.uBend.value.set(
        THREE.MathUtils.clamp(-musclesTilt.x * 0.022, -0.30, 0.30),
        THREE.MathUtils.clamp(musclesTilt.y * 0.015, -0.20, 0.20)
      );
      skeletonUniforms.uBend.value.set(
        THREE.MathUtils.clamp(-skeletonTilt.x * 0.026, -0.36, 0.36),
        THREE.MathUtils.clamp(skeletonTilt.y * 0.018, -0.24, 0.24)
      );

      // 4. Update ghost visibility & Fresnel intensity
      musclesMat.opacity = muscleAlpha;
      musclesUniforms.uGhostGlow.value = muscleAlpha;
      musclesCarrier.visible = muscleAlpha > 0.008;

      skeletonMat.opacity = skeletonAlpha;
      skeletonUniforms.uGhostGlow.value = skeletonAlpha;
      skeletonCarrier.visible = skeletonAlpha > 0.008;
    },

    getSplashAnchor(outVec) {
      rootGroup.updateMatrixWorld(true);
      skinCarrier.getWorldPosition(outVec);
      outVec.y += 1.35 * rootGroup.scale.x;
      return outVec;
    },
  };
}
