import * as THREE from 'three';
import { WiggleBone } from './wiggleBone.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/**
 * Generates paired 512x1024 pebbled crimson boxing-leather Albedo, Roughness, and Bump maps.
 * v in [0, 1]: 0 = top cap center, 1 = bottom cap center.
 */
function createLeatherTextures() {
  const width = 512;
  const height = 1024;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d');
  const aImg = aCtx.createImageData(width, height);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d');
  const rImg = rCtx.createImageData(width, height);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(width, height);

  const aData = aImg.data;
  const rData = rImg.data;
  const bData = bImg.data;

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);

    // Reinforced dark leather top & bottom collar bands
    const topCollar = smoothstep(0.06, 0.085, v) * (1 - smoothstep(0.145, 0.165, v));
    const botCollar = smoothstep(0.875, 0.895, v) * (1 - smoothstep(0.935, 0.955, v));
    const darkTrim = Math.max(topCollar, botCollar);

    // Classic crisp white gym stripe pair in upper third
    const stripe1 = smoothstep(0.245, 0.252, v) * (1 - smoothstep(0.278, 0.285, v));
    const stripe2 = smoothstep(0.298, 0.304, v) * (1 - smoothstep(0.312, 0.318, v));
    const whiteStripe = Math.max(stripe1, stripe2);

    // Horizontal stitched seams
    const hSeam1 = Math.exp(-Math.pow((v - 0.155) / 0.004, 2));
    const hSeam2 = Math.exp(-Math.pow((v - 0.885) / 0.004, 2));
    const hSeam = Math.max(hSeam1, hSeam2);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const theta = u * Math.PI * 2;
      const nx = Math.cos(theta);
      const ny = Math.sin(theta);

      // Periodic pebbled cowhide leather grain
      const macro = smoothNoise(nx * 3.5 + 4.2, ny * 3.5 + v * 12.0);
      const grain = smoothNoise(nx * 24.0 + 11.3, ny * 24.0 + v * 76.0);
      const micro = smoothNoise(nx * 54.0 + 2.7, ny * 54.0 + v * 170.0);
      const pebble = grain * 0.65 + micro * 0.35;

      // 4 vertical panel stitching lines at 0, 90, 180, 270 deg
      const panelPhase = Math.abs(Math.sin(theta * 2));
      const vSeam = Math.exp(-Math.pow(panelPhase / 0.035, 2)) * smoothstep(0.08, 0.16, v) * (1 - smoothstep(0.86, 0.94, v));

      // Subtle dashed white stitching along collar seams
      const stitchDash = Math.sin(theta * 48) > 0.2 ? 1 : 0;
      const stitchMark = hSeam * stitchDash * 0.7;

      // Deep rich boxing-ring scarlet leather base
      let r = 202 + (macro - 0.5) * 18 + (pebble - 0.5) * 14;
      let g = 18 + (macro - 0.5) * 7 + (pebble - 0.5) * 6;
      let b = 22 + (macro - 0.5) * 8 + (pebble - 0.5) * 6;

      // Slight rich dark shading toward top/bottom caps
      const endDark = (1 - smoothstep(0.0, 0.12, v)) * 0.25 + smoothstep(0.88, 1.0, v) * 0.28;
      r *= 1 - endDark;
      g *= 1 - endDark;
      b *= 1 - endDark;

      // Dark charcoal-black reinforced leather collar bands
      if (darkTrim > 0.001) {
        r = lerp(r, 26 + pebble * 14, darkTrim * 0.92);
        g = lerp(g, 24 + pebble * 12, darkTrim * 0.92);
        b = lerp(b, 27 + pebble * 12, darkTrim * 0.92);
      }

      // Crisp white athletic gym stripes
      if (whiteStripe > 0.001) {
        const wCol = 238 + (pebble - 0.5) * 12;
        r = lerp(r, wCol, whiteStripe * 0.94);
        g = lerp(g, wCol - 4, whiteStripe * 0.94);
        b = lerp(b, wCol - 8, whiteStripe * 0.94);
      }

      // Panel seam shadow darkening
      const seamDark = Math.max(vSeam * 0.48, hSeam * 0.55);
      r *= 1 - seamDark;
      g *= 1 - seamDark;
      b *= 1 - seamDark;

      // Subtle light stitching threads
      if (stitchMark > 0.05) {
        r = lerp(r, 210, stitchMark * 0.55);
        g = lerp(g, 200, stitchMark * 0.55);
        b = lerp(b, 195, stitchMark * 0.55);
      }

      // Satin-glossy leather roughness (slightly more matte on dark collars & seams)
      let rough = 0.34 + (pebble - 0.5) * 0.11 + (macro - 0.5) * 0.06;
      rough = lerp(rough, 0.52, darkTrim * 0.8);
      rough = lerp(rough, 0.44, whiteStripe * 0.6);
      rough += seamDark * 0.28;
      rough = clamp(rough, 0.20, 0.88);

      // Tactile leather grain + recessed seams bump map
      let bump = 0.5 + (pebble - 0.5) * 0.38 - seamDark * 0.42 + stitchMark * 0.18;
      bump = clamp(bump, 0, 1);

      const idx = (y * width + x) * 4;
      aData[idx] = clamp(Math.round(r), 0, 255);
      aData[idx + 1] = clamp(Math.round(g), 0, 255);
      aData[idx + 2] = clamp(Math.round(b), 0, 255);
      aData[idx + 3] = 255;

      const rVal = Math.round(rough * 255);
      rData[idx] = rVal;
      rData[idx + 1] = rVal;
      rData[idx + 2] = rVal;
      rData[idx + 3] = 255;

      const bVal = Math.round(bump * 255);
      bData[idx] = bVal;
      bData[idx + 1] = bVal;
      bData[idx + 2] = bVal;
      bData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.flipY = false;
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;
  albedoMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.flipY = false;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.flipY = false;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 4;

  return { albedoMap, roughnessMap, bumpMap };
}

/**
 * Builds 4 realistic linked steel hanging chains converging from the ceiling swivel ring
 * down to the 4 D-rings on the punching bag collar.
 */
function createHangingChains(topY, botY, bagTopRadius) {
  const group = new THREE.Group();

  const chromeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c8d0d8'),
    metalness: 0.92,
    roughness: 0.22,
    envMapIntensity: 1.2,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#30363e'),
    metalness: 0.85,
    roughness: 0.36,
    envMapIntensity: 0.9,
  });

  const strapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#18191c'),
    roughness: 0.72,
    metalness: 0.08,
  });

  // Top swivel ring right beneath the ceiling mount
  const swivelRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.026, 12, 28), chromeMat);
  swivelRing.position.set(0, topY - 0.14, 0);
  group.add(swivelRing);

  const linkGeom = new THREE.TorusGeometry(0.056, 0.017, 8, 16);
  // Elongate torus into authentic oval chain link
  linkGeom.scale(0.68, 1.25, 1.0);

  const dRingGeom = new THREE.TorusGeometry(0.075, 0.02, 10, 20);
  const strapGeom = new THREE.BoxGeometry(0.14, 0.32, 0.045);

  const upVec = new THREE.Vector3(0, 1, 0);
  const startPt = new THREE.Vector3(0, topY - 0.2, 0);
  const endPt = new THREE.Vector3();
  const dir = new THREE.Vector3();

  // 4 chains at 45°, 135°, 225°, 315° so all 4 are richly visible in 3D from the front!
  for (let c = 0; c < 4; c++) {
    const angle = (c + 0.5) * (Math.PI / 2);
    const rx = Math.cos(angle) * (bagTopRadius * 0.86);
    const rz = Math.sin(angle) * (bagTopRadius * 0.86);
    endPt.set(rx, botY + 0.06, rz);

    dir.subVectors(endPt, startPt);
    const chainLen = dir.length();
    const chainDir = dir.clone().normalize();
    const alignQuat = new THREE.Quaternion().setFromUnitVectors(upVec, chainDir);

    const linkCount = Math.max(8, Math.round(chainLen / 0.115));
    for (let i = 0; i < linkCount; i++) {
      const f = (i + 0.5) / linkCount;
      const link = new THREE.Mesh(linkGeom, chromeMat);
      link.position.lerpVectors(startPt, endPt, f);
      link.quaternion.copy(alignQuat);
      // Alternate every link by 90° around the chain axis!
      link.rotateY(i % 2 === 0 ? 0 : Math.PI / 2);
      group.add(link);
    }

    // D-ring & black nylon/leather mounting tab stitched onto the top rim of the bag
    const dRing = new THREE.Mesh(dRingGeom, chromeMat);
    dRing.position.set(rx, botY + 0.02, rz);
    dRing.rotation.y = -angle + Math.PI / 2;
    group.add(dRing);

    const strap = new THREE.Mesh(strapGeom, strapMat);
    strap.position.set(
      Math.cos(angle) * (bagTopRadius * 0.96),
      botY - 0.14,
      Math.sin(angle) * (bagTopRadius * 0.96)
    );
    strap.rotation.y = -angle + Math.PI / 2;
    group.add(strap);

    // Small metal rivet on strap
    const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 10), darkSteelMat);
    rivet.position.copy(strap.position);
    rivet.position.y -= 0.05;
    rivet.rotation.set(Math.PI / 2, 0, -angle + Math.PI / 2);
    group.add(rivet);
  }

  return group;
}

/**
 * Builds the 7-bone skinned 3D red leather heavy punching bag (extending along -Y from y=0 to y=-bagHeight)
 * with smooth Gaussian skinning and an interactive vertex impact-dent shader hook.
 */
function createSkinnedBag(bagHeight, baseRadius, impactUniforms) {
  const lengthSegs = 96;
  const radialSegs = 64;
  const ringStride = radialSegs + 1;
  const vertexCount = (lengthSegs + 1) * ringStride;

  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const skinIndices = new Uint16Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);

  // 7 spine bones from top collar (t=0) down to bottom cap (t=1)
  const boneStations = [0.0, 0.17, 0.34, 0.51, 0.68, 0.84, 1.0];

  const computeSkinning = (t) => {
    if (t <= 0.04) {
      return { idx: [0, 1, 2, 3], w: [1, 0, 0, 0] };
    }
    const sigma = 0.145;
    const rawW = boneStations.map((s) => {
      const d = (t - s) / sigma;
      return Math.exp(-0.5 * d * d);
    });
    const topPin = 1 - smoothstep(0.04, 0.12, t);
    if (topPin > 0) rawW[0] += topPin * 8.0;

    const pairs = rawW
      .map((weight, index) => ({ index, weight }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4);
    const sum = pairs.reduce((acc, p) => acc + p.weight, 0) || 1;
    return {
      idx: pairs.map((p) => p.index),
      w: pairs.map((p) => p.weight / sum),
    };
  };

  // Classic plump heavy-bag axial profile (domed stitched top, fuller weighted belly, rounded heavy bottom)
  const getBagRadiusAndY = (t) => {
    const capT = 0.085;
    let r;
    let y;

    if (t < capT) {
      const f = t / capT;
      const a = f * (Math.PI / 2);
      r = baseRadius * Math.sin(a);
      y = -(1 - Math.cos(a)) * (baseRadius * 0.34);
    } else if (t > 1 - capT) {
      const f = (1 - t) / capT;
      const a = f * (Math.PI / 2);
      const botR = baseRadius * 1.035;
      r = botR * Math.sin(a);
      y = -bagHeight + (1 - Math.cos(a)) * (botR * 0.36);
    } else {
      const bodyF = (t - capT) / (1 - 2 * capT);
      const yTop = -(baseRadius * 0.34);
      const yBot = -bagHeight + baseRadius * 1.035 * 0.36;
      y = lerp(yTop, yBot, bodyF);
      // Natural filled heavy-bag profile: slightly heavier/plumper toward lower belly
      const belly = Math.sin(bodyF * Math.PI) * 0.045;
      const sag = smoothstep(0.35, 0.95, bodyF) * 0.035;
      // Subtle collar seam indents at top & bottom trim
      const seamIndent =
        (Math.exp(-Math.pow((t - 0.155) / 0.009, 2)) +
          Math.exp(-Math.pow((t - 0.885) / 0.009, 2))) *
        0.018;
      r = baseRadius * (1.0 + belly + sag - seamIndent);
    }

    return { r, y };
  };

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const { r, y } = getBagRadiusAndY(t);
    const skin = computeSkinning(t);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = (j === radialSegs ? 0 : u) * Math.PI * 2;
      // Very subtle organic leather filling fullness (not mathematically sterile)
      const organic = 1 + 0.008 * Math.sin(theta * 4) * smoothstep(0.1, 0.25, t) * (1 - smoothstep(0.78, 0.92, t));
      const rad = r * organic;

      const idx = i * ringStride + j;
      positions[idx * 3] = Math.cos(theta) * rad;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = Math.sin(theta) * rad;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t;

      skinIndices[idx * 4] = skin.idx[0];
      skinIndices[idx * 4 + 1] = skin.idx[1];
      skinIndices[idx * 4 + 2] = skin.idx[2];
      skinIndices[idx * 4 + 3] = skin.idx[3];

      skinWeights[idx * 4] = skin.w[0];
      skinWeights[idx * 4 + 1] = skin.w[1];
      skinWeights[idx * 4 + 2] = skin.w[2];
      skinWeights[idx * 4 + 3] = skin.w[3];
    }
  }

  const indices = [];
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      // Outward winding around -Y axis
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Verify outward normals at mid-body
  const midIdx = Math.floor(lengthSegs * 0.5) * ringStride;
  const nAttr = geometry.attributes.normal;
  if (nAttr.getX(midIdx) < 0) {
    for (let k = 0; k < indices.length; k += 3) {
      const tmp = indices[k + 1];
      indices[k + 1] = indices[k + 2];
      indices[k + 2] = tmp;
    }
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
  }

  // Seam-weld normals seamlessly along u=0 / u=1 and poles
  const normA = geometry.attributes.normal;
  const n0 = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  for (let i = 0; i <= lengthSegs; i++) {
    if (i === 0) {
      for (let j = 0; j <= radialSegs; j++) normA.setXYZ(j, 0, 1, 0);
    } else if (i === lengthSegs) {
      for (let j = 0; j <= radialSegs; j++) normA.setXYZ(i * ringStride + j, 0, -1, 0);
    } else {
      const a = i * ringStride;
      const b = i * ringStride + radialSegs;
      n0.fromBufferAttribute(normA, a);
      n1.fromBufferAttribute(normA, b);
      n0.add(n1).normalize();
      normA.setXYZ(a, n0.x, n0.y, n0.z);
      normA.setXYZ(b, n0.x, n0.y, n0.z);
    }
  }
  normA.needsUpdate = true;

  // Build 7-bone chain
  const bones = [];
  let prevY = 0;
  for (let b = 0; b < boneStations.length; b++) {
    const bone = new THREE.Bone();
    bone.name = `Bag${b}`;
    const targetY = -boneStations[b] * bagHeight;
    bone.position.set(0, b === 0 ? 0 : targetY - prevY, 0);
    prevY = targetY;
    if (b > 0) bones[b - 1].add(bone);
    bones.push(bone);
  }

  const { albedoMap, roughnessMap, bumpMap } = createLeatherTextures();
  const material = new THREE.MeshPhysicalMaterial({
    map: albedoMap,
    roughnessMap,
    bumpMap,
    bumpScale: 0.012,
    metalness: 0.06,
    roughness: 1.0,
    clearcoat: 0.34,
    clearcoatRoughness: 0.32,
    reflectivity: 0.85,
    envMapIntensity: 0.65,
    sheen: 0.28,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#ff5555'),
  });

  // Subtle localized punch dent shader (deeper when bag stiffness slider is soft, crisp when stiff!)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uImpactY = impactUniforms.uImpactY;
    shader.uniforms.uImpactDir = impactUniforms.uImpactDir;
    shader.uniforms.uImpactForce = impactUniforms.uImpactForce;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uImpactY;
        uniform vec2 uImpactDir;
        uniform float uImpactForce;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (uImpactForce > 0.001) {
          float dy = (transformed.y - uImpactY) / 0.85;
          float hBell = exp(-dy * dy);
          vec2 radial = normalize(transformed.xz + vec2(1e-5));
          float facing = max(0.0, dot(radial, -uImpactDir));
          float dent = hBell * pow(facing, 1.8) * uImpactForce;
          transformed.xz += uImpactDir * dent;
          // Subtle lateral bulge when squished
          float bulge = hBell * (1.0 - facing) * uImpactForce * 0.22;
          transformed.xz += radial * bulge;
        }`
      );
  };
  material.customProgramCacheKey = () => 'punching-bag-dent';

  const skinnedMesh = new THREE.SkinnedMesh(geometry, material);
  skinnedMesh.name = 'punching-bag';
  skinnedMesh.frustumCulled = false;

  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.add(bones[0]);
  skinnedMesh.bind(skeleton);

  return { mesh: skinnedMesh, bones };
}

/**
 * Creates the ceiling-mounted 3D red leather punching bag actor with real pendulum swing,
 * 6 internal spring-bone flex joints, localized punch denting, hover-swipe hitting,
 * click jabbing, drag-and-release, and live Stugheid / Demping / Gewicht controls!
 */
export function createPunchingBagActor(camera) {
  const bagHeight = 3.85;
  const bagRadius = 0.68;
  const chainLength = 2.05; // Distance from ceiling mount down to top collar of bag

  const impactUniforms = {
    uImpactY: { value: -bagHeight * 0.5 },
    uImpactDir: { value: new THREE.Vector2(1, 0) },
    uImpactForce: { value: 0 },
  };

  // Root group aligned to screen space at the ceiling mount
  const rootGroup = new THREE.Group();
  rootGroup.name = 'punching-bag-root';

  // Ceiling anchor sits at local (0, 0, 0) of ceilingMount
  const ceilingMount = new THREE.Group();
  rootGroup.add(ceilingMount);

  // Heavy ceiling steel mounting bracket + bolts (anchored firmly to the ceiling!)
  const bracketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#252a30'),
    metalness: 0.88,
    roughness: 0.32,
    envMapIntensity: 0.9,
  });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.14, 24), bracketMat);
  plate.position.set(0, -0.02, 0);
  ceilingMount.add(plate);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.16, 16), bracketMat);
  hub.position.set(0, -0.10, 0);
  ceilingMount.add(hub);

  // Pendulum pivots directly around the ceiling swivel at (0, -0.14, 0)
  const pendulumPivot = new THREE.Group();
  pendulumPivot.position.set(0, -0.14, 0);
  ceilingMount.add(pendulumPivot);

  const chains = createHangingChains(0, -chainLength, bagRadius);
  pendulumPivot.add(chains);

  const { mesh: bagMesh, bones } = createSkinnedBag(bagHeight, bagRadius, impactUniforms);
  bagMesh.position.set(0, -chainLength, 0);
  pendulumPivot.add(bagMesh);

  // Attach 6 WiggleBones down the punching bag body (Bag1 -> Bag6)
  const wiggleBones = [];
  for (let i = 1; i < bones.length; i++) {
    wiggleBones.push(new WiggleBone(bones[i], { stiffness: 700, damping: 24, maxAngle: 0.35 }));
  }

  // Live slider parameters (0..1 normalized)
  const params = {
    stiffness: 0.55, // 0 = slap/rubber, 1 = steenhard
    damping: 0.35,   // 0 = veerkrachtig/bouncy, 1 = zwaar gedempt
    weight: 0.45,    // 0 = lichte speedbag, 1 = zware bokszak
  };

  function applySliderParamsToBones() {
    const s = params.stiffness;
    const d = params.damping;

    // Exponential stiffness curve so the full 0..100% slider range feels dramatic & tactile!
    // s=0 -> 95 (floppy rubber bag!), s=0.55 -> 680 (realistic leather bag), s=1 -> 4200 (rock-hard sandbag!)
    const baseK = 95 * Math.pow(44, s);
    // Natural damping ratio scales smoothly with Demping slider (0.14 bouncy -> 1.15 deadened)
    const zeta = lerp(0.14, 1.12, d);
    const maxAng = lerp(0.68, 0.04, Math.pow(s, 0.85));

    for (let i = 0; i < wiggleBones.length; i++) {
      const frac = i / Math.max(1, wiggleBones.length - 1);
      // Slight taper so bottom cap stays cohesive even at low stiffness
      const segK = baseK * (1 + frac * 0.25);
      const segC = 2 * Math.sqrt(segK) * zeta;
      wiggleBones[i].stiffness = segK;
      wiggleBones[i].damping = segC;
      wiggleBones[i].maxAngle = maxAng * (1 - frac * 0.2);
    }
  }
  applySliderParamsToBones();

  // Ceiling pendulum state: swings in Z (left-right on screen) and X (front-back depth!)
  let angleZ = 0;
  let angleX = 0;
  let velZ = 0;
  let velX = 0;

  // Impact dent spring state
  let dentPos = 0;
  let dentVel = 0;

  // Cursor interaction state (hover-swipe punching + drag-and-release)
  const prevCursorWorld = new THREE.Vector3();
  const currCursorWorld = new THREE.Vector3();
  const cursorVelWorld = new THREE.Vector3();
  let hasCursor = false;
  let isDragging = false;
  let dragTargetAngleZ = 0;
  let dragTargetAngleX = 0;
  let lastHitTimeMs = 0;

  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camForward = new THREE.Vector3();
  const invMountMat = new THREE.Matrix4();
  const localPt = new THREE.Vector3();
  const localVel = new THREE.Vector3();
  const bagCenterLocal = new THREE.Vector3();
  const tmpWorld = new THREE.Vector3();
  let lastWorldCenter = new THREE.Vector3();

  const updateCeilingPlacement = () => {
    camera.updateMatrixWorld(true);
    camera.matrixWorld.extractBasis(camRight, camUp, camForward);
    // Notice camera's local +Z points BACKWARD (toward viewer), so -camForward is into screen

    // Visible half-height at distance 10 from PerspectiveCamera(50 deg):
    const halfHeight = 10 * Math.tan((camera.fov * 0.5) * (Math.PI / 180));
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const responsiveScale = aspect < 0.72 ? 0.94 * (aspect / 0.72) : 0.94;
    const scale = Math.max(0.56, responsiveScale);

    // Anchor ceiling mount right at the top edge of the viewport!
    ceilingMount.position.copy(lastWorldCenter).addScaledVector(camUp, halfHeight + 0.08);
    // Align ceilingMount's local Y with screen UP (camUp) and local Z toward camera
    const basisMat = new THREE.Matrix4().makeBasis(camRight, camUp, camForward);
    ceilingMount.quaternion.setFromRotationMatrix(basisMat);
    ceilingMount.scale.setScalar(scale);
    ceilingMount.updateMatrixWorld(true);
  };

  /**
   * Delivers a punch impulse at a given local point on the bag with velocity vector localPush (in ceilingMount space).
   */
  const applyPunchImpulse = (hitLocalY, pushX, pushZ, strengthScale = 1.0) => {
    // Weight slider controls bag inertia (0 = light speedbag 2.1x response, 1 = heavy 80kg bag 0.42x response)
    const massFactor = lerp(2.1, 0.42, params.weight);
    // Lever arm from ceiling pivot down to hit point (normalized)
    const distFromPivot = clamp(-hitLocalY, chainLength * 0.7, chainLength + bagHeight);
    const leverNorm = distFromPivot / (chainLength + bagHeight * 0.5);

    // 1. Transfer impulse into ceiling pendulum swing (angleZ = left/right, angleX = forward/back)
    velZ += clamp(pushX * 0.095 * leverNorm * massFactor * strengthScale, -5.5, 5.5);
    velX += clamp(-pushZ * 0.085 * leverNorm * massFactor * strengthScale, -4.5, 4.5);

    // 2. Apply localized impulse right into the WiggleBones nearest the impact height!
    const bagLocalY = clamp(hitLocalY + chainLength, -bagHeight, 0);
    const impactFrac = clamp(-bagLocalY / bagHeight, 0, 1);

    // Convert push direction into world space for WiggleBone velocities
    const worldPush = new THREE.Vector3(pushX, 0, pushZ)
      .applyQuaternion(ceilingMount.quaternion)
      .multiplyScalar(0.55 * massFactor * strengthScale * lerp(1.6, 0.35, params.stiffness));

    for (let i = 0; i < wiggleBones.length; i++) {
      const boneFrac = (i + 1) / wiggleBones.length;
      const distF = Math.abs(boneFrac - impactFrac);
      const localWeight = Math.exp(-(distF * distF) / (2 * 0.24 * 0.24));
      wiggleBones[i].velocity.addScaledVector(worldPush, localWeight);
    }

    // 3. Trigger localized leather impact dent (soft bag dents deeply, hard bag stays firm!)
    const horizLen = Math.hypot(pushX, pushZ);
    if (horizLen > 0.05) {
      impactUniforms.uImpactY.value = bagLocalY;
      impactUniforms.uImpactDir.value.set(pushX / horizLen, pushZ / horizLen);
      const squishiness = lerp(1.0, 0.14, params.stiffness);
      const dentKick = clamp(horizLen * 0.085 * squishiness * massFactor * strengthScale, 0, 0.34);
      dentVel += dentKick * 18;
    }
  };

  return {
    group: rootGroup,
    isCeilingAnchored: true,

    getParams() {
      return { ...params };
    },

    setParam(key, value01) {
      if (!(key in params)) return;
      params[key] = clamp(value01, 0, 1);
      applySliderParamsToBones();
    },

    setResponsiveScale() {
      updateCeilingPlacement();
    },

    placeAtWorldCenter(worldCenter) {
      lastWorldCenter.copy(worldCenter);
      updateCeilingPlacement();
      angleZ = 0;
      angleX = 0;
      velZ = 0;
      velX = 0;
      dentPos = 0;
      dentVel = 0;
      hasCursor = false;
      isDragging = false;
      pendulumPivot.rotation.set(0, 0, 0);
      for (let i = 0; i < bones.length; i++) bones[i].quaternion.identity();
      rootGroup.updateMatrixWorld(true);
      wiggleBones.forEach((wb) => wb.reset());
    },

    giveEntranceImpulse() {
      // Friendly crisp jab right when you open the punching bag so you immediately see it swing & flex!
      applyPunchImpulse(-(chainLength + bagHeight * 0.55), 14.0, -4.0, 1.0);
    },

    /**
     * Hover-swipe interaction: moving cursor briskly through the punching bag hits it!
     */
    setTargetWorld(worldPos) {
      const now = performance.now();
      currCursorWorld.copy(worldPos);

      if (!hasCursor) {
        prevCursorWorld.copy(worldPos);
        hasCursor = true;
        return;
      }

      // Compute velocity in ceilingMount local space
      ceilingMount.updateMatrixWorld(true);
      invMountMat.copy(ceilingMount.matrixWorld).invert();

      localPt.copy(currCursorWorld).applyMatrix4(invMountMat);
      localVel
        .copy(currCursorWorld)
        .sub(prevCursorWorld)
        .applyQuaternion(ceilingMount.quaternion.clone().invert());

      prevCursorWorld.copy(currCursorWorld);

      if (isDragging) {
        // Pull bag smoothly sideways on its ceiling chains
        const pivotY = -0.14;
        const dy = Math.min(-1.2, localPt.y - pivotY);
        dragTargetAngleZ = clamp(Math.atan2(localPt.x, -dy), -0.95, 0.95);
        dragTargetAngleX = clamp(-localVel.y * 0.08, -0.35, 0.35);
        return;
      }

      // Check whether cursor is passing across the punching bag's current body position!
      const bagMidDist = chainLength + bagHeight * 0.5;
      const bagCenterX = Math.sin(angleZ) * bagMidDist;
      const bagTopY = -0.14 - Math.cos(angleZ) * (chainLength - 0.15);
      const bagBotY = -0.14 - Math.cos(angleZ) * (chainLength + bagHeight + 0.15);

      const dx = localPt.x - bagCenterX;
      const inY = localPt.y <= bagTopY && localPt.y >= bagBotY;
      const inX = Math.abs(dx) <= bagRadius * 1.38;
      const speed = Math.hypot(localVel.x, localVel.y);

      if (inY && inX && speed > 0.045 && now - lastHitTimeMs > 28) {
        lastHitTimeMs = now;
        // Swipe across bag -> punch horizontally + slight depth punch into screen!
        const pushX = clamp(localVel.x * 26, -24, 24);
        const pushZ = -Math.min(Math.abs(localVel.x) * 9 + Math.abs(localVel.y) * 5, 11);
        applyPunchImpulse(localPt.y, pushX, pushZ, 0.82);
      }
    },

    /**
     * Direct click / tap jab onto the bag + optional drag initiation.
     */
    handlePointerDownWorld(worldPos) {
      ceilingMount.updateMatrixWorld(true);
      invMountMat.copy(ceilingMount.matrixWorld).invert();
      localPt.copy(worldPos).applyMatrix4(invMountMat);

      const bagMidDist = chainLength + bagHeight * 0.5;
      const bagCenterX = Math.sin(angleZ) * bagMidDist;
      const bagTopY = -0.14 - Math.cos(angleZ) * (chainLength - 0.25);
      const bagBotY = -0.14 - Math.cos(angleZ) * (chainLength + bagHeight + 0.25);

      const dx = localPt.x - bagCenterX;
      const hitBag = localPt.y <= bagTopY && localPt.y >= bagBotY && Math.abs(dx) <= bagRadius * 1.6;

      if (hitBag) {
        // Direct punch right where you clicked! Clicking left pushes right, clicking center punches straight back!
        const sideKick = -dx * 16;
        const depthKick = -16;
        applyPunchImpulse(localPt.y, sideKick, depthKick, 1.15);
        isDragging = true;
        const dy = Math.min(-1.2, localPt.y + 0.14);
        dragTargetAngleZ = clamp(Math.atan2(localPt.x, -dy), -0.95, 0.95);
      }
    },

    handlePointerUp() {
      isDragging = false;
    },

    update(dt) {
      const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);

      // 1. Ceiling Pendulum Physics (true gravity + slider-controlled damping & weight)
      const substeps = 4;
      const h = clampedDt / substeps;
      // Gravity frequency scales gently with weight (lighter speedbag oscillates slightly quicker)
      const gravityFreq = lerp(19.5, 11.5, params.weight);
      const pendDamp = lerp(0.55, 4.2, params.damping);

      for (let s = 0; s < substeps; s++) {
        if (isDragging) {
          const dragK = 85;
          const dragC = 14;
          velZ += ((dragTargetAngleZ - angleZ) * dragK - velZ * dragC) * h;
          velX += ((dragTargetAngleX - angleX) * dragK - velX * dragC) * h;
        } else {
          const accZ = -gravityFreq * Math.sin(angleZ) - pendDamp * velZ;
          const accX = -gravityFreq * Math.sin(angleX) - pendDamp * velX;
          velZ += accZ * h;
          velX += accX * h;
        }

        angleZ = clamp(angleZ + velZ * h, -1.18, 1.18);
        angleX = clamp(angleX + velX * h, -0.78, 0.78);
      }

      pendulumPivot.rotation.set(angleX, 0, angleZ);

      // 2. Impact leather dent spring rebound
      const dentK = lerp(160, 420, params.stiffness);
      const dentC = lerp(14, 34, params.damping);
      for (let s = 0; s < substeps; s++) {
        const dentAcc = -dentK * dentPos - dentC * dentVel;
        dentVel += dentAcc * h;
        dentPos += dentVel * h;
      }
      dentPos = clamp(dentPos, 0, 0.34);
      impactUniforms.uImpactForce.value = dentPos;

      // 3. Reset all bag bones (including Bag0) and solve WiggleBone chain!
      for (let i = 0; i < bones.length; i++) {
        bones[i].quaternion.identity();
      }
      rootGroup.updateMatrixWorld(true);
      for (let i = 0; i < wiggleBones.length; i++) {
        wiggleBones[i].update(clampedDt);
      }
    },

    getSplashAnchor(outVec) {
      rootGroup.updateMatrixWorld(true);
      bones[3].getWorldPosition(outVec);
      return outVec;
    },
  };
}
