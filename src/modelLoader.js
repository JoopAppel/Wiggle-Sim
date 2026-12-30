import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as fflate from 'three/addons/libs/fflate.module.js';
import { WiggleBone } from './wiggleBone.js';

const DEG2RAD = Math.PI / 180;

/**
 * Picks tuned spring physics parameters per bone based on anatomical naming.
 * Includes progressive fluid underwater wave tuning for multi-bone tentacle chains (T1_0..T8_9).
 */
function getSpringParamsForBone(parentBone, childBone, isSingleChain) {
  if (isSingleChain) {
    return { stiffness: 520, damping: 18, maxAngle: 0.85 };
  }

  // Octopus fleshy upper body / mantle dome spine: Mantle_0 -> Mantle_4
  const mantleMatch = parentBone.name.match(/^Mantle_(\d+)$/i);
  if (mantleMatch) {
    const seg = parseInt(mantleMatch[1], 10);
    const mantleCurve = [
      { stiffness: 290, damping: 10.5, maxAngle: 0.40 },
      { stiffness: 250, damping: 9.5, maxAngle: 0.44 },
      { stiffness: 310, damping: 12.0, maxAngle: 0.38 },
      { stiffness: 420, damping: 16.0, maxAngle: 0.30 },
    ];
    return mantleCurve[Math.min(seg, mantleCurve.length - 1)];
  }

  // Mantle side lobes (lateral jello squish) & top crown crest
  if (/^Mantle[LR]_\d+$/i.test(parentBone.name)) {
    return { stiffness: 290, damping: 11.0, maxAngle: 0.36 };
  }
  if (/^Crown_\d+$/i.test(parentBone.name)) {
    return { stiffness: 310, damping: 11.5, maxAngle: 0.34 };
  }

  // Eye/brow stalks: lively organic bobble with controlled angle so eyes stay natural
  if (/^Brow[LR]_\d+$/i.test(parentBone.name)) {
    return { stiffness: 360, damping: 13.0, maxAngle: 0.25 };
  }

  // Front forehead webbing hood, fleshy side cheeks, and soft underbelly
  if (/^HoodF_\d+$/i.test(parentBone.name)) {
    return { stiffness: 320, damping: 12.0, maxAngle: 0.32 };
  }
  if (/^Cheek[LR]_\d+$/i.test(parentBone.name)) {
    return { stiffness: 340, damping: 12.5, maxAngle: 0.30 };
  }
  if (/^Belly_\d+$/i.test(parentBone.name)) {
    return { stiffness: 340, damping: 12.5, maxAngle: 0.28 };
  }

  // Tentacle chains: T1_0 -> T1_1 -> ... -> T1_9
  // Fluid, sinuous waves through the base & mid-tentacle, progressively stiffer & crisper toward the tips!
  const tentMatch = parentBone.name.match(/^T\d+_(\d+)$/i);
  if (tentMatch) {
    const seg = parseInt(tentMatch[1], 10);
    const tentacleCurve = [
      { stiffness: 390, damping: 14.0, maxAngle: 0.38 }, // seg 0: muscular base
      { stiffness: 340, damping: 12.5, maxAngle: 0.42 }, // seg 1: upper wave
      { stiffness: 310, damping: 11.5, maxAngle: 0.44 }, // seg 2: fluid mid-upper
      { stiffness: 320, damping: 12.0, maxAngle: 0.43 }, // seg 3: fluid middle
      { stiffness: 380, damping: 15.0, maxAngle: 0.38 }, // seg 4: mid-lower transition
      { stiffness: 520, damping: 22.0, maxAngle: 0.32 }, // seg 5: firmer lower curl
      { stiffness: 700, damping: 32.0, maxAngle: 0.26 }, // seg 6: stiffer outer curl
      { stiffness: 920, damping: 45.0, maxAngle: 0.21 }, // seg 7: crisp near-tip
      { stiffness: 1180, damping: 60.0, maxAngle: 0.17 }, // seg 8: sturdy curled tip
    ];
    return tentacleCurve[Math.min(seg, tentacleCurve.length - 1)];
  }

  const name = `${parentBone.name} ${childBone.name}`.toLowerCase();

  if (/shoulder|clavicle/.test(name)) {
    return { stiffness: 680, damping: 28, maxAngle: 0.34 };
  }
  if (/head|neck/.test(name)) {
    return { stiffness: 300, damping: 11, maxAngle: 0.68 };
  }
  if (/spine|chest|torso/.test(name)) {
    return { stiffness: 460, damping: 19, maxAngle: 0.42 };
  }
  if (/hand|wrist|finger/.test(name)) {
    return { stiffness: 250, damping: 10, maxAngle: 0.85 };
  }
  if (/arm|forearm|elbow/.test(name)) {
    return { stiffness: 280, damping: 11, maxAngle: 0.82 };
  }
  if (/foot|toe|ankle/.test(name)) {
    return { stiffness: 280, damping: 12, maxAngle: 0.72 };
  }
  if (/leg|thigh|shin|knee/.test(name)) {
    return { stiffness: 310, damping: 12, maxAngle: 0.78 };
  }
  return { stiffness: 380, damping: 15, maxAngle: 0.72 };
}

/**
 * Automatically wires conflict-free WiggleBone spring chains across any rigged skeleton
 * (humanoid Mixamo rigs, 8-tentacle octopus rigs, or single chains).
 */
function setupRiggedWiggle(rootObj) {
  const allBones = [];
  const queue = [rootObj];

  // Breadth-first traversal guarantees parents always precede children
  while (queue.length > 0) {
    const node = queue.shift();
    if (node.isBone) {
      node.userData.restQuaternion = node.quaternion.clone();
      allBones.push(node);
    }
    for (const child of node.children) {
      queue.push(child);
    }
  }

  const rootBones = allBones.filter((b) => !b.parent || !b.parent.isBone);
  const isSingleChain = allBones.every(
    (b) => b.children.filter((c) => c.isBone && c.position.lengthSq() > 1e-6).length <= 1
  );

  const wiggleBones = [];
  const drivenParents = new Set();

  for (const bone of allBones) {
    const boneChildren = bone.children.filter(
      (c) => c.isBone && c.position.lengthSq() > 1e-6
    );
    if (boneChildren.length === 0) continue;

    // On branching root bones (e.g. mixamorigHips or octopus Head with 8 tentacles),
    // keep the root anchor controlled directly by the cursor and wiggle every outgoing branch!
    const isBranchingRoot = rootBones.includes(bone) && boneChildren.length > 1;
    if (isBranchingRoot) continue;

    let primaryChild = boneChildren[0];
    if (boneChildren.length > 1) {
      const spineMatch = boneChildren.find((c) =>
        /spine|neck|head|chest|torso/i.test(c.name)
      );
      if (spineMatch) {
        primaryChild = spineMatch;
      } else {
        let bestScore = -Infinity;
        for (const c of boneChildren) {
          const dir = c.position.clone().normalize();
          if (dir.y > bestScore) {
            bestScore = dir.y;
            primaryChild = c;
          }
        }
      }
    }

    const params = getSpringParamsForBone(bone, primaryChild, isSingleChain);
    wiggleBones.push(new WiggleBone(primaryChild, params));
    drivenParents.add(bone);
  }

  // Pick a great anchor bone for the shake-to-splash droplets
  const splashBone =
    allBones.find((b) => /headtop|head_end/i.test(b.name)) ||
    allBones.find((b) => /^head$/i.test(b.name)) ||
    allBones.find((b) => /head/i.test(b.name)) ||
    allBones[allBones.length - 1] ||
    null;

  return {
    allBones,
    drivenParents: Array.from(drivenParents),
    wiggleBones,
    splashBone,
  };
}

/**
 * Cleans up empty/stray meshes and upgrades untextured default FBX materials into a
 * sleek glossy satin finish while preserving embedded textures (e.g. octopus PBR maps).
 */
function polishLoadedScene(loadedRoot, options = {}) {
  const fallbackColor = options.fallbackColor || '#efe5cf';
  const fallbackSheen = options.fallbackSheen || '#c9eeff';

  const toRemove = [];
  let armatureVerts = 0;
  const looseRootMeshes = [];

  const isInsideArmature = (obj) => {
    let cur = obj.parent;
    while (cur && cur !== loadedRoot) {
      if (cur.isBone || /armature|skeleton|rig/i.test(cur.name)) return true;
      cur = cur.parent;
    }
    return false;
  };

  loadedRoot.traverse((obj) => {
    if (!obj.isMesh) return;

    const posAttr = obj.geometry?.attributes?.position;
    const count = posAttr ? posAttr.count : 0;

    if (count === 0) {
      toRemove.push(obj);
      return;
    }

    if (isInsideArmature(obj) || obj.isSkinnedMesh) {
      armatureVerts += count;
    } else if (obj.parent === loadedRoot) {
      looseRootMeshes.push({ obj, count });
    }
  });

  const looseTotal = looseRootMeshes.reduce((acc, m) => acc + m.count, 0);
  if (armatureVerts > 0 && armatureVerts > looseTotal * 5) {
    for (const { obj } of looseRootMeshes) {
      toRemove.push(obj);
    }
  }

  for (const obj of toRemove) {
    if (obj.parent) obj.parent.remove(obj);
  }

  const sharedFallbackMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(fallbackColor),
    roughness: 0.34,
    metalness: 0.08,
    clearcoat: 0.28,
    clearcoatRoughness: 0.26,
    reflectivity: 0.85,
    envMapIntensity: 0.55,
    sheen: 0.24,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(fallbackSheen),
  });

  const envIntensity = options.envMapIntensity ?? 0.55;

  loadedRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.frustumCulled = false;

    const upgradeMat = (m) => {
      if (!m) return sharedFallbackMaterial;
      if (!m.map && (m.isMeshPhongMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial)) {
        return sharedFallbackMaterial;
      }
      if ('envMapIntensity' in m) {
        m.envMapIntensity = envIntensity;
      }
      return m;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(upgradeMat);
    } else {
      obj.material = upgradeMat(obj.material);
    }
  });
}

/**
 * Parses raw ArrayBuffer of a .zip, .fbx, .glb, or .gltf asset into a Three.js Object3D.
 */
async function parseModelBuffer(arrayBuffer, filename = '') {
  const bytes = new Uint8Array(arrayBuffer);
  const lower = filename.toLowerCase();
  const isZip =
    lower.endsWith('.zip') || (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b);

  const blobUrls = [];
  const revokeAll = () => {
    for (const u of blobUrls) URL.revokeObjectURL(u);
  };

  try {
    let targetName = filename;
    let targetBuffer = arrayBuffer;
    const companionUrls = new Map();

    if (isZip) {
      const entries = fflate.unzipSync(bytes);
      const validKeys = Object.keys(entries).filter(
        (k) =>
          !k.startsWith('__MACOSX/') &&
          !k.split('/').pop().startsWith('._') &&
          entries[k].length > 0
      );

      for (const key of validKeys) {
        const base = key.split('/').pop().toLowerCase();
        if (/\.(png|jpe?g|webp|bin|tga)$/i.test(base)) {
          const blob = new Blob([entries[key]]);
          const url = URL.createObjectURL(blob);
          blobUrls.push(url);
          companionUrls.set(base, url);
          companionUrls.set(key.toLowerCase(), url);
        }
      }

      const modelKey =
        validKeys.find((k) => /\.glb$/i.test(k)) ||
        validKeys.find((k) => /\.gltf$/i.test(k)) ||
        validKeys.find((k) => /\.fbx$/i.test(k));

      if (!modelKey) {
        throw new Error('Geen .fbx, .glb of .gltf model gevonden in dit zip-bestand.');
      }

      const modelBytes = entries[modelKey];
      targetName = modelKey;
      targetBuffer = modelBytes.buffer.slice(
        modelBytes.byteOffset,
        modelBytes.byteOffset + modelBytes.byteLength
      );
    }

    const manager = new THREE.LoadingManager();
    if (companionUrls.size > 0) {
      manager.setURLModifier((reqUrl) => {
        const clean = decodeURIComponent(reqUrl).toLowerCase();
        const base = clean.split('/').pop();
        return companionUrls.get(clean) || companionUrls.get(base) || reqUrl;
      });
    }

    const targetLower = targetName.toLowerCase();

    if (targetLower.endsWith('.fbx')) {
      const fbxLoader = new FBXLoader(manager);
      return fbxLoader.parse(targetBuffer, '');
    }

    if (targetLower.endsWith('.glb') || targetLower.endsWith('.gltf')) {
      const gltfLoader = new GLTFLoader(manager);
      const gltf = await new Promise((resolve, reject) => {
        gltfLoader.parse(targetBuffer, '', resolve, reject);
      });
      return gltf.scene;
    }

    throw new Error(`Niet-ondersteund bestandsformaat: ${targetName}`);
  } finally {
    if (blobUrls.length > 0) {
      window.setTimeout(revokeAll, 5000);
    }
  }
}

/**
 * Wraps a loaded 3D Object3D into the unified interactive wiggle actor interface.
 * Supports grabbing by a specific bone (e.g. anchorBoneName: 'Head' for the octopus)
 * so the cursor holds the head directly while all tentacles trail fluidly behind it.
 */
function wrapLoadedModel(loadedRoot, camera, options = {}) {
  polishLoadedScene(loadedRoot, options);

  loadedRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(loadedRoot);
  const size = new THREE.Vector3();
  const boxCenter = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(boxCenter);

  const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
  const targetSize = options.targetSize ?? 3.55;
  const normScale = targetSize / maxDim;

  // Choose anchor pivot: specific bone (e.g. 'Head') OR bounding-box center
  let pivotRaw = boxCenter.clone();
  if (options.anchorBoneName) {
    const anchorBone = loadedRoot.getObjectByName(options.anchorBoneName);
    if (anchorBone) {
      anchorBone.getWorldPosition(pivotRaw);
    }
  }

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(normScale);
  loadedRoot.position.sub(pivotRaw);
  modelOffset.add(loadedRoot);

  if (options.initialRotationX) modelOffset.rotation.x = options.initialRotationX;
  if (options.initialRotationY) modelOffset.rotation.y = options.initialRotationY;
  if (options.initialRotationZ) modelOffset.rotation.z = options.initialRotationZ;

  const carrier = new THREE.Group();
  carrier.add(modelOffset);

  const rootGroup = new THREE.Group();
  rootGroup.add(carrier);

  rootGroup.updateMatrixWorld(true);
  const rig = setupRiggedWiggle(loadedRoot);

  const targetLocalPos = new THREE.Vector3();
  const prevCarrierPos = new THREE.Vector3();
  const carrierVel = new THREE.Vector3();
  const smoothTilt = new THREE.Vector2();
  const invRootMat = new THREE.Matrix4();
  const camUp = new THREE.Vector3();
  const restWorldPos = new THREE.Vector3();
  const tmpTip = new THREE.Vector3();

  const basePitchDeg = options.cameraPitchDeg ?? -12;
  const restUpOffset = options.restUpOffset ?? 0;

  const orientCarrier = () => {
    carrier.lookAt(camera.position);
    carrier.rotateX(basePitchDeg * DEG2RAD);
    carrier.rotateZ(THREE.MathUtils.clamp(-smoothTilt.x * 0.045, -0.35, 0.35));
    carrier.rotateX(THREE.MathUtils.clamp(smoothTilt.y * 0.03, -0.25, 0.25));
  };

  return {
    group: rootGroup,
    boneCount: rig.allBones.length,
    wiggleCount: rig.wiggleBones.length,

    setResponsiveScale(aspect) {
      const s = aspect < 0.72 ? aspect / 0.72 : 1.0;
      rootGroup.scale.setScalar(Math.max(0.58, s));
    },

    placeAtWorldCenter(worldCenter) {
      rootGroup.updateMatrixWorld(true);
      invRootMat.copy(rootGroup.matrixWorld).invert();
      camera.matrixWorld.extractBasis(new THREE.Vector3(), camUp, new THREE.Vector3());
      restWorldPos.copy(worldCenter).addScaledVector(camUp, restUpOffset * rootGroup.scale.x);
      targetLocalPos.copy(restWorldPos).applyMatrix4(invRootMat);
      carrier.position.copy(targetLocalPos);
      prevCarrierPos.copy(carrier.position);
      smoothTilt.set(0, 0);
      orientCarrier();
      rootGroup.updateMatrixWorld(true);
      rig.wiggleBones.forEach((wb) => wb.reset());
    },

    setTargetWorld(worldPos) {
      rootGroup.updateMatrixWorld(true);
      invRootMat.copy(rootGroup.matrixWorld).invert();
      targetLocalPos.copy(worldPos).applyMatrix4(invRootMat);
    },

    giveEntranceImpulse() {
      rig.wiggleBones.forEach((wb, i) => {
        const dir = i % 2 === 0 ? 1 : -1;
        wb.velocity.set(dir * 2.4, -1.2, 0.9);
      });
    },

    update(dt) {
      const lerpAlpha = Math.min(18 * dt, 1);
      prevCarrierPos.copy(carrier.position);
      carrier.position.lerp(targetLocalPos, lerpAlpha);

      if (dt > 0.0001) {
        carrierVel.subVectors(carrier.position, prevCarrierPos).divideScalar(dt);
        smoothTilt.x += (carrierVel.x - smoothTilt.x) * Math.min(10 * dt, 1);
        smoothTilt.y += (carrierVel.y - smoothTilt.y) * Math.min(10 * dt, 1);
      }

      orientCarrier();

      for (let i = 0; i < rig.drivenParents.length; i++) {
        const b = rig.drivenParents[i];
        b.quaternion.copy(b.userData.restQuaternion);
      }

      rootGroup.updateMatrixWorld(true);
      for (let i = 0; i < rig.wiggleBones.length; i++) {
        rig.wiggleBones[i].update(dt);
      }
    },

    getSplashAnchor(outVec) {
      rootGroup.updateMatrixWorld(true);
      if (rig.splashBone) {
        rig.splashBone.getWorldPosition(outVec);
      } else {
        carrier.getWorldPosition(tmpTip);
        outVec.copy(tmpTip).add(new THREE.Vector3(0.4, 0.7, 0));
      }
      return outVec;
    },
  };
}

export async function loadRiggedModelFromUrl(url, camera, options = {}) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Kon model niet laden (${res.status}): ${url}`);
  }
  const ab = await res.arrayBuffer();
  const root = await parseModelBuffer(ab, url);
  return wrapLoadedModel(root, camera, options);
}
