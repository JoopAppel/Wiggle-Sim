import * as THREE from '../vendor/three.module.min.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Deterministic lightweight 2D value noise for subtle organic peel variation.
 */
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
 * Generates paired Albedo, Roughness, and Bump maps for the 3D banana.
 * Deep, saturated golden-ripe banana yellow so ACESFilmic tone mapping keeps it
 * vivid and juicy (never washed-out cream-white).
 */
function createBananaTextures() {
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

  // Deep saturated golden banana stops (designed specifically for ACESFilmic)
  const stops = [
    { v: 0.0, r: 74, g: 46, b: 18 },     // inner woody cut pith
    { v: 0.018, r: 46, g: 27, b: 10 },   // crisp dark stem cut rim
    { v: 0.036, r: 66, g: 48, b: 14 },   // upper woody stem stalk
    { v: 0.085, r: 108, g: 136, b: 16 }, // fresh olive-green stem mid
    { v: 0.145, r: 168, g: 192, b: 12 }, // vibrant lime-chartreuse neck
    { v: 0.22, r: 245, g: 202, b: 6 },   // shoulder transition to golden yellow
    { v: 0.34, r: 255, g: 196, b: 4 },   // rich luminous ripe banana yellow
    { v: 0.60, r: 255, g: 184, b: 2 },   // warm sunlit golden belly
    { v: 0.80, r: 255, g: 194, b: 6 },   // bright lower banana yellow
    { v: 0.89, r: 224, g: 172, b: 10 },  // warm ochre transition near tip
    { v: 0.942, r: 120, g: 76, b: 14 },  // toasted collar of blossom nub
    { v: 0.964, r: 52, g: 28, b: 10 },   // dark woody blossom nub
    { v: 1.0, r: 34, g: 18, b: 7 },      // deep espresso blossom tip
  ];

  function sampleStopColor(v) {
    for (let i = 0; i < stops.length - 1; i++) {
      const s0 = stops[i];
      const s1 = stops[i + 1];
      if (v <= s1.v) {
        const f = smootherstep(s0.v, s1.v, v);
        return [lerp(s0.r, s1.r, f), lerp(s0.g, s1.g, f), lerp(s0.b, s1.b, f)];
      }
    }
    const last = stops[stops.length - 1];
    return [last.r, last.g, last.b];
  }

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const [baseR, baseG, baseB] = sampleStopColor(v);

    const bodyMask = smootherstep(0.14, 0.26, v) * (1 - smootherstep(0.86, 0.955, v));
    const stemMask = 1 - smootherstep(0.11, 0.19, v);
    const nubMask = smootherstep(0.945, 0.968, v);
    const cutFaceMask = 1 - smootherstep(0.009, 0.022, v);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const theta = u * Math.PI * 2;
      const nx = Math.cos(theta);
      const ny = Math.sin(theta);

      const organic = smoothNoise(nx * 2.2 + 5.1, ny * 2.2 + v * 7.5);
      const fine = smoothNoise(nx * 8.0 + 13.7, ny * 8.0 + v * 32.0);

      // 5 longitudinal banana peel ridges
      const ridgeCrest = Math.pow(0.5 + 0.5 * Math.cos(5 * theta), 2.2);
      const bellyFactor = 0.5 - 0.5 * Math.cos(theta);

      let r = baseR;
      let g = baseG;
      let b = baseB;

      if (bodyMask > 0.001) {
        // Subtle warm golden ridge definition & rich honey undertone on belly
        r += bodyMask * (ridgeCrest * 6 + bellyFactor * 4 + (organic - 0.5) * 8);
        g += bodyMask * (ridgeCrest * 2 - bellyFactor * 9 + (organic - 0.5) * 6);
        b += bodyMask * ((fine - 0.5) * 3);

        // Very subtle organic ripe edge tint along the 5 ridges near ends
        const ridgeEdge =
          ridgeCrest *
          bodyMask *
          (smoothstep(0.68, 0.90, v) * 0.45 + (1 - smoothstep(0.17, 0.34, v)) * 0.38);
        r = lerp(r, 178, ridgeEdge * 0.4);
        g = lerp(g, 128, ridgeEdge * 0.45);
        b = lerp(b, 14, ridgeEdge * 0.35);
      }

      // Fibrous woody streaks on the stem stalk
      const stemFiber = Math.sin(theta * 14 + organic * 3.0) * 0.5 + 0.5;
      if (stemMask > 0.001) {
        const fiberDelta = (stemFiber - 0.5) * 24 * stemMask * (1 - cutFaceMask);
        r += fiberDelta;
        g += fiberDelta * 0.85;
        b += fiberDelta * 0.35;
      }

      // Subtle concentric rings on the cut stem top
      if (cutFaceMask > 0.001) {
        const ring = Math.sin(v * 340) * 0.5 + 0.5;
        r += (ring - 0.5) * 18 * cutFaceMask;
        g += (ring - 0.5) * 13 * cutFaceMask;
        b += (ring - 0.5) * 6 * cutFaceMask;
      }

      // Velvety satin peel roughness (~0.36) so color stays richly saturated while glossy
      let rough = 0.36;
      rough += (1 - bodyMask) * 0.24;
      rough = lerp(rough, 0.72, stemMask * 0.8);
      rough = lerp(rough, 0.86, nubMask);
      rough = lerp(rough, 0.90, cutFaceMask);
      rough += bodyMask * ((fine - 0.5) * 0.05 - ridgeCrest * 0.04);
      rough = clamp(rough, 0.22, 0.95);

      // Subtle bump: fibrous stem & gentle waxy peel
      let bump = 0.5;
      bump += stemMask * (1 - cutFaceMask) * (stemFiber - 0.5) * 0.45;
      bump += bodyMask * (fine - 0.5) * 0.05;
      bump += nubMask * (fine - 0.5) * 0.35;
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
 * C2-smooth single continuous axial profile with ZERO piecewise steps or seams!
 * Evaluates cross-section radius for normalized arc parameter t in [0, 1] and angle theta.
 */
function getBananaRadius(t, theta) {
  // Smooth end caps (beveled flat cut stem at t=0, rounded blossom tip at t=1)
  const startCap = t < 0.02 ? Math.sin((t / 0.02) * Math.PI * 0.5) : 1.0;
  const endCap = t > 0.972 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.972) / 0.028, 2))) : 1.0;

  // Continuous stalk -> graceful shoulder swell -> sleek Cavendish body -> smooth taper -> tiny blossom nub
  // Base woody stalk profile (slight flare at cut top, slender middle neck)
  const cutFlare = 0.028 * Math.exp(-Math.pow((t - 0.025) / 0.032, 2));
  const stalkBase = 0.098 + cutFlare;

  // Smooth S-curve rise from stem neck (t ~ 0.11..0.34) into main banana body
  const shoulderRise = smootherstep(0.105, 0.34, t);

  // Smooth falloff from main body into lower tapered tip (t ~ 0.72..0.96)
  const tipFall = 1.0 - smootherstep(0.71, 0.962, t);

  // Gentle mid-body belly fullness peaking near t = 0.52
  const bellySwell = 0.042 * Math.exp(-Math.pow((t - 0.52) / 0.22, 2));

  // Cute subtle blossom button right before tip close (t ~ 0.965)
  const blossomButton = 0.014 * Math.exp(-Math.pow((t - 0.968) / 0.016, 2));

  // Sleek, iconic Cavendish proportions: stem ~0.10, plump mid-body ~0.385, blossom nub ~0.105
  const bodyEnvelope = shoulderRise * tipFall;
  const baseR = (stalkBase + bodyEnvelope * (0.275 + bellySwell) + blossomButton) * startCap * endCap;

  // 5 sculpted longitudinal banana peel facets/ridges (smoothly faded in/out over shoulder & tip)
  const bodyRidgeMask = smootherstep(0.14, 0.30, t) * (1.0 - smootherstep(0.80, 0.955, t));
  const fiveRidges = Math.pow(0.5 + 0.5 * Math.cos(5 * theta), 1.6);
  const ridgeMod = 1.0 + bodyRidgeMask * (fiveRidges * 0.088 - 0.028);

  // Subtle woody pentagonal stalk cross-section
  const stemMask = smootherstep(0.015, 0.04, t) * (1.0 - smootherstep(0.11, 0.20, t));
  const stemFacet = 1.0 + stemMask * 0.07 * Math.cos(5 * theta);

  // Natural fuller outer convex belly (theta = PI)
  const bellyMod = 1.0 + bodyRidgeMask * (-Math.cos(theta)) * 0.038;

  return baseR * ridgeMod * stemFacet * bellyMod;
}

/**
 * Creates the rigged 5-bone glossy 3D Banana SkinnedMesh with smooth parallel-transport
 * geometry, seam-welded normals, and studio PBR maps.
 */
export function createRiggedBanana() {
  // Sleek, unmistakable C-crescent banana spine curve (+X right, +Y up, +Z toward viewer)
  const rawControlPoints = [
    new THREE.Vector3(-0.18, 1.66, -0.02), // woody stem cut top (curving slightly inward)
    new THREE.Vector3(-0.34, 1.36, 0.0),   // mid stem stalk
    new THREE.Vector3(-0.46, 1.00, 0.02),  // neck / shoulder (root Bone anchor)
    new THREE.Vector3(-0.50, 0.34, 0.06),  // upper body curving down
    new THREE.Vector3(-0.24, -0.32, 0.07), // mid belly sweeping right
    new THREE.Vector3(0.26, -0.88, 0.05),  // lower curve
    new THREE.Vector3(0.92, -1.10, 0.01),  // lower taper curving right
    new THREE.Vector3(1.42, -0.90, -0.02), // iconic upward-hooked banana tip!
  ];

  const rawCurve = new THREE.CatmullRomCurve3(rawControlPoints, false, 'centripetal', 0.5);

  const boneStations = [0.13, 0.34, 0.56, 0.78, 0.96];
  const rootAnchor = rawCurve.getPointAt(boneStations[0]);

  const shiftedPoints = rawControlPoints.map((p) => p.clone().sub(rootAnchor));
  const spineCurve = new THREE.CatmullRomCurve3(shiftedPoints, false, 'centripetal', 0.5);

  const midVisualPoint = spineCurve.getPointAt(0.50);

  const lengthSegs = 144;
  const radialSegs = 64;

  // Build smooth Parallel Transport (Bishop) frames along the spine
  const centers = [];
  const tangents = [];
  const normals = [];
  const binormals = [];

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    centers.push(spineCurve.getPointAt(t));
    tangents.push(spineCurve.getTangentAt(t).normalize());
  }

  const initBinormal = new THREE.Vector3(0, 0, 1);
  const initNormal = new THREE.Vector3().crossVectors(initBinormal, tangents[0]).normalize();
  if (initNormal.x < 0) initNormal.negate();
  const firstBinormal = new THREE.Vector3().crossVectors(tangents[0], initNormal).normalize();

  normals.push(initNormal);
  binormals.push(firstBinormal);

  const rotAxis = new THREE.Vector3();
  const rotQuat = new THREE.Quaternion();
  for (let i = 1; i <= lengthSegs; i++) {
    const prevT = tangents[i - 1];
    const currT = tangents[i];
    const prevN = normals[i - 1].clone();
    rotAxis.crossVectors(prevT, currT);
    const sinLen = rotAxis.length();
    if (sinLen > 1e-6) {
      rotAxis.divideScalar(sinLen);
      const angle = Math.acos(clamp(prevT.dot(currT), -1, 1));
      rotQuat.setFromAxisAngle(rotAxis, angle);
      prevN.applyQuaternion(rotQuat);
    }
    prevN.addScaledVector(currT, -prevN.dot(currT)).normalize();
    const currB = new THREE.Vector3().crossVectors(currT, prevN).normalize();
    normals.push(prevN);
    binormals.push(currB);
  }

  const ringStride = radialSegs + 1;
  const vertexCount = (lengthSegs + 1) * ringStride;

  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const skinIndices = new Uint16Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);

  const pos = new THREE.Vector3();

  function computeSkinning(t) {
    if (t <= 0.085) {
      return { idx: [0, 1, 2, 3], w: [1, 0, 0, 0] };
    }

    const sigma = 0.165;
    const rawW = boneStations.map((s) => {
      const d = (t - s) / sigma;
      return Math.exp(-0.5 * d * d);
    });

    const rigidBlend = 1 - smoothstep(0.085, 0.19, t);
    if (rigidBlend > 0) {
      rawW[0] = lerp(rawW[0], 10.0, rigidBlend);
    }

    const pairs = rawW
      .map((weight, index) => ({ index, weight }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4);

    let sum = pairs.reduce((acc, p) => acc + p.weight, 0);
    if (sum < 1e-6) sum = 1;

    return {
      idx: pairs.map((p) => p.index),
      w: pairs.map((p) => p.weight / sum),
    };
  }

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const center = centers[i];
    const T = tangents[i];
    const N = normals[i];
    const B = binormals[i];
    const skin = computeSkinning(t);

    const stemCutInset = t < 0.008 ? (1 - t / 0.008) * 0.015 : 0;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = (j === radialSegs ? 0 : u) * Math.PI * 2;
      const radius = getBananaRadius(t, theta);

      const cosT = Math.cos(theta) * 1.03;
      const sinT = Math.sin(theta) * 0.97;

      pos
        .copy(center)
        .addScaledVector(T, stemCutInset)
        .addScaledVector(N, cosT * radius)
        .addScaledVector(B, sinT * radius);

      const vIdx = i * ringStride + j;
      positions[vIdx * 3] = pos.x;
      positions[vIdx * 3 + 1] = pos.y;
      positions[vIdx * 3 + 2] = pos.z;

      uvs[vIdx * 2] = u;
      uvs[vIdx * 2 + 1] = t;

      skinIndices[vIdx * 4] = skin.idx[0];
      skinIndices[vIdx * 4 + 1] = skin.idx[1];
      skinIndices[vIdx * 4 + 2] = skin.idx[2];
      skinIndices[vIdx * 4 + 3] = skin.idx[3];

      skinWeights[vIdx * 4] = skin.w[0];
      skinWeights[vIdx * 4 + 1] = skin.w[1];
      skinWeights[vIdx * 4 + 2] = skin.w[2];
      skinWeights[vIdx * 4 + 3] = skin.w[3];
    }
  }

  const indices = [];
  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);

      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Verify outward winding
  const midRing = Math.floor(lengthSegs * 0.5);
  const testIdx = midRing * ringStride;
  const nAttr = geometry.attributes.normal;
  const testNorm = new THREE.Vector3(nAttr.getX(testIdx), nAttr.getY(testIdx), nAttr.getZ(testIdx));
  if (testNorm.dot(normals[midRing]) < 0) {
    for (let k = 0; k < indices.length; k += 3) {
      const tmp = indices[k + 1];
      indices[k + 1] = indices[k + 2];
      indices[k + 2] = tmp;
    }
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
  }

  // Seam-weld normals seamlessly along u=0 / u=1 and clean cap normals
  const normalAttr = geometry.attributes.normal;
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();

  for (let i = 0; i <= lengthSegs; i++) {
    if (i === 0) {
      for (let j = 0; j <= radialSegs; j++) {
        normalAttr.setXYZ(j, -tangents[0].x, -tangents[0].y, -tangents[0].z);
      }
    } else if (i === lengthSegs) {
      const tEnd = tangents[lengthSegs];
      for (let j = 0; j <= radialSegs; j++) {
        const idx = i * ringStride + j;
        normalAttr.setXYZ(idx, tEnd.x, tEnd.y, tEnd.z);
      }
    } else {
      const idx0 = i * ringStride;
      const idxLast = i * ringStride + radialSegs;
      nA.fromBufferAttribute(normalAttr, idx0);
      nB.fromBufferAttribute(normalAttr, idxLast);
      nA.add(nB).normalize();
      normalAttr.setXYZ(idx0, nA.x, nA.y, nA.z);
      normalAttr.setXYZ(idxLast, nA.x, nA.y, nA.z);
    }
  }
  normalAttr.needsUpdate = true;

  // Build 5-bone skeletal hierarchy
  const bones = [];
  const boneNames = ['Bone', 'Bone001', 'Bone002', 'Bone003', 'Bone004'];
  let prevWorldPos = new THREE.Vector3(0, 0, 0);

  for (let b = 0; b < boneStations.length; b++) {
    const bone = new THREE.Bone();
    bone.name = boneNames[b];
    const stationPos = spineCurve.getPointAt(boneStations[b]);
    if (b === 0) {
      bone.position.copy(stationPos);
    } else {
      bone.position.copy(stationPos).sub(prevWorldPos);
      bones[b - 1].add(bone);
    }
    prevWorldPos = stationPos;
    bones.push(bone);
  }

  // Velvety glossy stylized 3D banana material (saturated yellow with crisp studio sheen)
  const { albedoMap, roughnessMap, bumpMap } = createBananaTextures();
  const material = new THREE.MeshPhysicalMaterial({
    map: albedoMap,
    roughnessMap,
    bumpMap,
    bumpScale: 0.005,
    metalness: 0.14,
    roughness: 1.0,
    clearcoat: 0.3,
    clearcoatRoughness: 0.28,
    reflectivity: 0.85,
    envMapIntensity: 0.38,
    sheen: 0.28,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color('#ffd000'),
  });

  const skinnedMesh = new THREE.SkinnedMesh(geometry, material);
  skinnedMesh.name = 'banana';
  skinnedMesh.frustumCulled = false;

  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.add(bones[0]);
  skinnedMesh.bind(skeleton);

  return {
    mesh: skinnedMesh,
    bones,
    skeleton,
    visualCenterOffset: midVisualPoint.clone(),
  };
}
