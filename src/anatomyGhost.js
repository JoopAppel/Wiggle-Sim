import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WiggleBone } from './wiggleBone.js';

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
 * Adds luminous Fresnel ghost rim glow to the trailing Muscles & Skeleton materials.
 */
function addGhostFresnel(material, uniforms, fresnelColorHex) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGhostGlow = uniforms.uGhostGlow;
    shader.uniforms.uFresnelColor = { value: new THREE.Color(fresnelColorHex) };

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
  };
  material.customProgramCacheKey = () => `anatomy-fresnel-${fresnelColorHex}`;
}

/**
 * Subtle, graceful limb & spine spring parameters scaled slightly per ghost layer
 * so arms, hands, legs, feet, and head sway lightly and naturally in motion.
 */
function getSubtleLimbParams(parentBoneName, stiffnessScale) {
  const n = parentBoneName.toLowerCase();
  let base;
  if (n.startsWith('spine')) {
    base = { stiffness: 680, damping: 28, maxAngle: 0.14 };
  } else if (n.startsWith('chest')) {
    base = { stiffness: 640, damping: 26, maxAngle: 0.14 };
  } else if (n.startsWith('neck')) {
    base = { stiffness: 520, damping: 21, maxAngle: 0.18 };
  } else if (n.startsWith('head')) {
    base = { stiffness: 480, damping: 20, maxAngle: 0.18 };
  } else if (n.startsWith('upperarm')) {
    base = { stiffness: 450, damping: 18.5, maxAngle: 0.25 };
  } else if (n.startsWith('forearm')) {
    base = { stiffness: 390, damping: 16.5, maxAngle: 0.29 };
  } else if (n.startsWith('hand')) {
    base = { stiffness: 370, damping: 15.5, maxAngle: 0.22 };
  } else if (n.startsWith('thigh')) {
    base = { stiffness: 510, damping: 21.5, maxAngle: 0.20 };
  } else if (n.startsWith('shin')) {
    base = { stiffness: 430, damping: 18.5, maxAngle: 0.25 };
  } else if (n.startsWith('foot')) {
    base = { stiffness: 410, damping: 17.5, maxAngle: 0.18 };
  } else {
    base = { stiffness: 520, damping: 22, maxAngle: 0.18 };
  }

  // Keep damping proportional to sqrt(stiffnessScale) so bounce feel stays smooth and graceful
  const dampScale = Math.sqrt(stiffnessScale);
  return {
    stiffness: base.stiffness * stiffnessScale,
    damping: base.damping * dampScale,
    maxAngle: base.maxAngle * (1 + (1 - stiffnessScale) * 0.45),
  };
}

/**
 * Clones a clean independent Skeleton + SkinnedMesh rig for one anatomy layer
 * (sharing the exact same Skeleton across depth pre-pass & visible ghost pass when two-pass).
 */
function buildRiggedLayer(sourceMesh, colorMaterial, { twoPass = false, baseRenderOrder = 10, stiffnessScale = 1.0 }) {
  const carrier = new THREE.Group();

  const origSkeleton = sourceMesh.skeleton;
  const origRootBone =
    origSkeleton.bones.find((b) => !b.parent || !b.parent.isBone) || origSkeleton.bones[0];

  // Deep-clone bone tree & reconstruct Skeleton in exact original bone index order
  const clonedRootBone = origRootBone.clone(true);
  const boneByName = new Map();
  clonedRootBone.traverse((o) => {
    if (o.isBone) {
      o.userData.restQuaternion = o.quaternion.clone();
      boneByName.set(o.name, o);
    }
  });

  const clonedBones = origSkeleton.bones.map((origB) => boneByName.get(origB.name));
  const clonedInverses = origSkeleton.boneInverses.map((inv) => inv.clone());
  const layerSkeleton = new THREE.Skeleton(clonedBones, clonedInverses);

  carrier.add(clonedRootBone);

  const bindMatrix = sourceMesh.bindMatrix.clone();

  if (twoPass) {
    const depthMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
    });
    const depthMesh = new THREE.SkinnedMesh(sourceMesh.geometry, depthMat);
    depthMesh.frustumCulled = false;
    depthMesh.renderOrder = baseRenderOrder;
    depthMesh.bind(layerSkeleton, bindMatrix);
    carrier.add(depthMesh);
  }

  const visualMesh = new THREE.SkinnedMesh(sourceMesh.geometry, colorMaterial);
  visualMesh.frustumCulled = false;
  visualMesh.renderOrder = twoPass ? baseRenderOrder + 1 : baseRenderOrder;
  visualMesh.bind(layerSkeleton, bindMatrix);
  carrier.add(visualMesh);

  // Wire conflict-free WiggleBones across Spine, Chest, Neck, Head, Arms, Hands, Thighs, Shins, Feet
  const wiggleBones = [];
  const drivenParents = [];

  const queue = [clonedRootBone];
  while (queue.length > 0) {
    const bone = queue.shift();
    const boneChildren = bone.children.filter((c) => c.isBone && c.position.lengthSq() > 1e-6);
    for (const c of boneChildren) queue.push(c);

    if (boneChildren.length === 0) continue;
    // Pelvis (root) has 3 outgoing branches (Spine, ThighL, ThighR) -> kept anchored on carrier
    if (bone === clonedRootBone && boneChildren.length > 1) continue;

    let primaryChild = boneChildren[0];
    if (boneChildren.length > 1) {
      // On Chest (children: Neck, UpperArmL, UpperArmR), drive Chest from Neck so arms swing independently
      const neckChild = boneChildren.find((c) => /neck|head|spine/i.test(c.name));
      if (neckChild) primaryChild = neckChild;
    }

    const params = getSubtleLimbParams(bone.name, stiffnessScale);
    wiggleBones.push(new WiggleBone(primaryChild, params));
    drivenParents.push(bone);
  }

  return {
    carrier,
    visualMesh,
    rootBone: clonedRootBone,
    wiggleBones,
    drivenParents,

    resetBones() {
      for (let i = 0; i < drivenParents.length; i++) {
        drivenParents[i].quaternion.copy(drivenParents[i].userData.restQuaternion);
      }
      carrier.updateMatrixWorld(true);
      for (let i = 0; i < wiggleBones.length; i++) {
        wiggleBones[i].reset();
      }
    },

    updateBones(dt) {
      for (let i = 0; i < drivenParents.length; i++) {
        drivenParents[i].quaternion.copy(drivenParents[i].userData.restQuaternion);
      }
      carrier.updateMatrixWorld(true);
      for (let i = 0; i < wiggleBones.length; i++) {
        wiggleBones[i].update(dt);
      }
    },
  };
}

/**
 * Loads the 3 aligned & rigged anatomical layers (Skin, Muscles, Skeleton) from models/anatomy-layers.glb
 * and creates an interactive ghost-trail actor where EVERY layer's limbs & head also sway lightly in motion:
 *   - At rest: ONLY clean sculpted Skin is visible
 *   - On motion: Crimson Muscles trail behind Skin, luminous Skeleton trails behind Muscles,
 *     and arms, hands, legs, feet, spine & head sway gently on all 3 layers!
 */
export async function loadAnatomyGhostActor(url, camera) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Could not load anatomy model (${res.status}): ${url}`);
  }
  const ab = await res.arrayBuffer();

  const gltfLoader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => {
    gltfLoader.parse(ab, '', resolve, reject);
  });

  gltf.scene.updateMatrixWorld(true);

  let skinSrc = null;
  let musclesSrc = null;
  let skeletonSrc = null;

  gltf.scene.traverse((obj) => {
    if (!obj.isSkinnedMesh) return;
    const n = obj.name.toLowerCase();
    if (n.includes('skin')) skinSrc = obj;
    else if (n.includes('muscle')) musclesSrc = obj;
    else if (n.includes('skeleton')) skeletonSrc = obj;
  });

  if (!skinSrc || !musclesSrc || !skeletonSrc) {
    throw new Error('Could not find rigged Skin, Muscles, and Skeleton layers in anatomy-layers.glb');
  }

  const musclesUniforms = { uGhostGlow: { value: 0 } };
  const skeletonUniforms = { uGhostGlow: { value: 0 } };

  // Layer 0: Skin — solid satin alabaster-skin sculpture with subtle limb sway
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
  const skinLayer = buildRiggedLayer(skinSrc, skinMat, {
    twoPass: false,
    baseRenderOrder: 10,
    stiffnessScale: 1.0,
  });

  // Layer 1: Muscles — glowing translucent crimson écorché ghost with slightly looser limb sway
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
  addGhostFresnel(musclesMat, musclesUniforms, '#ff3d5a');
  const musclesLayer = buildRiggedLayer(musclesSrc, musclesMat, {
    twoPass: true,
    baseRenderOrder: 11,
    stiffnessScale: 0.86,
  });
  musclesLayer.carrier.visible = false;

  // Layer 2: Skeleton — luminous ivory-cyan X-ray bone ghost with ethereal drifting limb sway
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
  addGhostFresnel(skeletonMat, skeletonUniforms, '#8cebff');
  const skeletonLayer = buildRiggedLayer(skeletonSrc, skeletonMat, {
    twoPass: true,
    baseRenderOrder: 13,
    stiffnessScale: 0.74,
  });
  skeletonLayer.carrier.visible = false;

  const rootGroup = new THREE.Group();
  rootGroup.add(skinLayer.carrier);
  rootGroup.add(musclesLayer.carrier);
  rootGroup.add(skeletonLayer.carrier);

  const targetLocalPos = new THREE.Vector3();
  const skinPos = new THREE.Vector3();
  const prevSkinPos = new THREE.Vector3();
  const skinVel = new THREE.Vector3();

  const musclesSpring = new SpringVec3(145, 14.0);
  const skeletonSpring = new SpringVec3(74, 10.0);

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
    carrier.rotateZ(THREE.MathUtils.clamp(-tiltVec.x * 0.036, -0.28, 0.28));
    carrier.rotateX(THREE.MathUtils.clamp(tiltVec.y * 0.022, -0.18, 0.18));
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
      skinLayer.carrier.position.copy(skinPos);

      musclesSpring.reset(skinPos);
      skeletonSpring.reset(skinPos);
      musclesLayer.carrier.position.copy(skinPos);
      skeletonLayer.carrier.position.copy(skinPos);

      skinTilt.set(0, 0);
      musclesTilt.set(0, 0);
      skeletonTilt.set(0, 0);

      orientLayer(skinLayer.carrier, skinTilt);
      orientLayer(musclesLayer.carrier, musclesTilt);
      orientLayer(skeletonLayer.carrier, skeletonTilt);

      rootGroup.updateMatrixWorld(true);
      skinLayer.resetBones();
      musclesLayer.resetBones();
      skeletonLayer.resetBones();

      musclesMat.opacity = 0;
      skeletonMat.opacity = 0;
      musclesLayer.carrier.visible = false;
      skeletonLayer.carrier.visible = false;
    },

    setTargetWorld(worldPos) {
      rootGroup.updateMatrixWorld(true);
      invRootMat.copy(rootGroup.matrixWorld).invert();
      targetLocalPos.copy(worldPos).applyMatrix4(invRootMat);
    },

    giveEntranceImpulse() {
      // Teasing 1-second ghost reveal + subtle limb sway right on load
      musclesSpring.vel.set(-3.4, 0.4, 0);
      skeletonSpring.vel.set(-5.6, 0.6, 0);
      for (const wb of skinLayer.wiggleBones) {
        wb.velocity.set(1.2, -0.3, 0.2);
      }
    },

    update(dt) {
      const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);

      // 1. Skin leads smoothly with cursor
      prevSkinPos.copy(skinPos);
      skinPos.lerp(targetLocalPos, Math.min(18 * clampedDt, 1));
      skinVel.subVectors(skinPos, prevSkinPos).divideScalar(clampedDt);
      skinLayer.carrier.position.copy(skinPos);

      // 2. Muscles & Skeleton chase Skin with staggered spring inertia
      musclesSpring.step(skinPos, clampedDt);
      skeletonSpring.step(skinPos, clampedDt);

      camera.getWorldDirection(camForward);
      rotMat.setFromMatrix4(rootGroup.matrixWorld).invert();
      localCamBack.copy(camForward).applyMatrix3(rotMat).normalize();

      const sepM = musclesSpring.pos.distanceTo(skinPos);
      const sepS = skeletonSpring.pos.distanceTo(skinPos);

      const muscleAlpha = smoothstep(0.025, 0.38, sepM) * 0.88;
      const skeletonAlpha = smoothstep(0.04, 0.58, sepS) * 0.84;

      musclesGoal.copy(musclesSpring.pos).addScaledVector(localCamBack, 0.08 * (muscleAlpha / 0.88));
      skeletonGoal.copy(skeletonSpring.pos).addScaledVector(localCamBack, 0.17 * (skeletonAlpha / 0.84));
      musclesLayer.carrier.position.copy(musclesGoal);
      skeletonLayer.carrier.position.copy(skeletonGoal);

      // 3. Subtle body lean per layer
      skinTilt.x += (skinVel.x - skinTilt.x) * Math.min(10 * clampedDt, 1);
      skinTilt.y += (skinVel.y - skinTilt.y) * Math.min(10 * clampedDt, 1);
      musclesTilt.x += (musclesSpring.vel.x - musclesTilt.x) * Math.min(7.5 * clampedDt, 1);
      musclesTilt.y += (musclesSpring.vel.y - musclesTilt.y) * Math.min(7.5 * clampedDt, 1);
      skeletonTilt.x += (skeletonSpring.vel.x - skeletonTilt.x) * Math.min(5.5 * clampedDt, 1);
      skeletonTilt.y += (skeletonSpring.vel.y - skeletonTilt.y) * Math.min(5.5 * clampedDt, 1);

      orientLayer(skinLayer.carrier, skinTilt);
      orientLayer(musclesLayer.carrier, musclesTilt);
      orientLayer(skeletonLayer.carrier, skeletonTilt);

      // 4. Solve subtle limb & spine WiggleBones independently for all 3 layers!
      rootGroup.updateMatrixWorld(true);
      skinLayer.updateBones(clampedDt);
      musclesLayer.updateBones(clampedDt);
      skeletonLayer.updateBones(clampedDt);

      // 5. Update ghost opacity & Fresnel rim intensity
      musclesMat.opacity = muscleAlpha;
      musclesUniforms.uGhostGlow.value = muscleAlpha;
      musclesLayer.carrier.visible = muscleAlpha > 0.008;

      skeletonMat.opacity = skeletonAlpha;
      skeletonUniforms.uGhostGlow.value = skeletonAlpha;
      skeletonLayer.carrier.visible = skeletonAlpha > 0.008;
    },

    getSplashAnchor(outVec) {
      rootGroup.updateMatrixWorld(true);
      skinLayer.carrier.getWorldPosition(outVec);
      outVec.y += 1.35 * rootGroup.scale.x;
      return outVec;
    },
  };
}
