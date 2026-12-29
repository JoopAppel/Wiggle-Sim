import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as fflate from 'three/addons/libs/fflate.module.js';
import { WiggleBone } from './wiggleBone.js';

const DEG2RAD = Math.PI / 180;

/**
 * Picks tuned spring physics parameters per bone based on anatomical naming.
 */
function getSpringParamsForBone(parentBone, childBone, isSingleChain) {
  if (isSingleChain) {
    return { stiffness: 520, damping: 18, maxAngle: 0.85 };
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
 * (single spine chains as well as multi-limb humanoid rigs like Mixamo FBX/GLB).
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

    // On multi-limb rigs (e.g. mixamorigHips with Spine + LeftUpLeg + RightUpLeg),
    // keep the root pelvis controlled by the carrier and start wiggle chains on its branches.
    const isBranchingRoot = rootBones.includes(bone) && boneChildren.length > 1;
    if (isBranchingRoot) continue;

    let primaryChild = boneChildren[0];
    if (boneChildren.length > 1) {
      // Prefer spine/neck/head continuation on torso junctions like Spine2
      const spineMatch = boneChildren.find((c) =>
        /spine|neck|head|chest|torso/i.test(c.name)
      );
      if (spineMatch) {
        primaryChild = spineMatch;
      } else {
        // Fallback: pick child most aligned with local +Y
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

  // Pick a great anchor bone for the shake-to-splash droplets (prefer Head/HeadTop, else deepest bone)
  let splashBone =
    allBones.find((b) => /headtop|head_end/i.test(b.name)) ||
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
 * sleek glossy satin finish matching our studio HDR lighting.
 */
function polishLoadedScene(loadedRoot, options = {}) {
  const fallbackColor = options.fallbackColor || '#efe5cf';
  const fallbackSheen = options.fallbackSheen || '#c9eeff';

  const toRemove = [];
  let armatureVerts = 0;
  let looseRootMeshes = [];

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

  // Hide stray unparented root meshes if an armature carries the real model
  const looseTotal = looseRootMeshes.reduce((acc, m) => acc + m.count, 0);
  if (armatureVerts > 0 && armatureVerts > looseTotal * 5) {
    for (const { obj } of looseRootMeshes) {
      toRemove.push(obj);
    }
  }

  for (const obj of toRemove) {
    if (obj.parent) obj.parent.remove(obj);
  }

  // Upgrade plain untextured Phong/Lambert materials to rich glossy MeshPhysicalMaterial
  const sharedBoneMaterial = new THREE.MeshPhysicalMaterial({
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

  loadedRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.frustumCulled = false;

    const upgradeMat = (m) => {
      if (!m) return sharedBoneMaterial;
      if (!m.map && (m.isMeshPhongMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial)) {
        return sharedBoneMaterial;
      }
      if ('envMapIntensity' in m) {
        m.envMapIntensity = Math.max(m.envMapIntensity ?? 0.5, 0.5);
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
        (k) => !k.startsWith('__MACOSX/') && !k.split('/').pop().startsWith('._') && entries[k].length > 0
      );

      // Register any companion images/bins as Blob URLs for TextureLoader/GLTFLoader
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
    // Allow async texture image decoding to finish before revoking companion blobs
    if (blobUrls.length > 0) {
      window.setTimeout(revokeAll, 5000);
    }
  }
}

/**
 * Wraps a loaded 3D Object3D into the unified interactive wiggle actor interface
 * used by main.js (same contract as the procedural banana).
 */
function wrapLoadedModel(loadedRoot, camera, options = {}) {
  polishLoadedScene(loadedRoot, options);

  // Measure bounding box & normalize height cleanly to ~3.4 world units
  loadedRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(loadedRoot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
  const targetHeight = options.targetSize ?? 3.55;
  const normScale = targetHeight / maxDim;

  const modelOffset = new THREE.Group();
  modelOffset.scale.setScalar(normScale);
  loadedRoot.position.sub(center);
  modelOffset.add(loadedRoot);

  // Slight optional pose angle tweak (e.g. subtle straightening)
  if (options.initialRotationY) modelOffset.rotation.y = options.initialRotationY;
  if (options.initialRotationZ) modelOffset.rotation.z = options.initialRotationZ;

  // Carrier follows the cursor smoothly and faces the camera
  const carrier = new THREE.Group();
  carrier.add(modelOffset);

  const rootGroup = new THREE.Group();
  rootGroup.add(carrier);

  // Wire automatic conflict-free multi-limb WiggleBone springs
  rootGroup.updateMatrixWorld(true);
  const rig = setupRiggedWiggle(loadedRoot);

  const targetLocalPos = new THREE.Vector3();
  const prevCarrierPos = new THREE.Vector3();
  const carrierVel = new THREE.Vector3();
  const smoothTilt = new THREE.Vector2();
  const invRootMat = new THREE.Matrix4();
  const tmpTip = new THREE.Vector3();

  const orientCarrier = () => {
    carrier.lookAt(camera.position);
    carrier.rotateX(-12 * DEG2RAD);
    // Subtle reactive lean from horizontal/vertical motion (feels awesome on both rigged and static models!)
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

    placeAtWorldCenter(worldPos) {
      rootGroup.updateMatrixWorld(true);
      invRootMat.copy(rootGroup.matrixWorld).invert();
      targetLocalPos.copy(worldPos).applyMatrix4(invRootMat);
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
        wb.velocity.set(dir * 2.2, -1.0, 0.7);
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

      // Restore every bone to its exact restQuaternion before solving WiggleBones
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

export async function loadRiggedModelFromFile(file, camera, options = {}) {
  const ab = await file.arrayBuffer();
  const root = await parseModelBuffer(ab, file.name);
  return wrapLoadedModel(root, camera, options);
}
