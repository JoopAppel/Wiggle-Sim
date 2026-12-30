import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Properly clones a hierarchy containing SkinnedMesh + Bone trees so each bird
 * gets an independent Skeleton and can be animated separately via AnimationMixer.
 */
function cloneSkinnedHierarchy(source) {
  const sourceLookup = new Map();
  const cloneLookup = new Map();
  const cloned = source.clone(true);

  const parallelTraverse = (a, b) => {
    sourceLookup.set(b, a);
    cloneLookup.set(a, b);
    for (let i = 0; i < a.children.length; i++) {
      parallelTraverse(a.children[i], b.children[i]);
    }
  };
  parallelTraverse(source, cloned);

  cloned.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const sourceMesh = sourceLookup.get(node);
    const sourceBones = sourceMesh.skeleton.bones;

    node.skeleton = sourceMesh.skeleton.clone();
    node.bindMatrix.copy(sourceMesh.bindMatrix);
    node.skeleton.bones = sourceBones.map((bone) => cloneLookup.get(bone));
    node.bind(node.skeleton, node.bindMatrix);
    node.frustumCulled = false;
  });

  return cloned;
}

/**
 * 1 + 2 + 3 V-formation layout (front-facing, flying toward +Z / camera):
 *
 *      [3]       [4]       [5]      Row 3 (3 trailing birds)
 *           [1]       [2]           Row 2 (2 wingmen)
 *                [0]                Row 1 (1 lead bird)
 *
 * Each row is spring-coupled to the row ahead of it, so steering the cursor
 * sends a fluid, banking wave down the entire V-formation.
 */
const BIRD_SPECS = [
  // Row 1 — Lead bird
  {
    row: 0,
    parentIndices: null,
    offset: new THREE.Vector3(0.0, -0.58, 1.05),
    wingspan: 2.05,
    stiffness: 210,
    damping: 21.5,
    phaseOffset: 0.0,
    flapRateMul: 1.0,
    wanderFreqX: 0.95,
    wanderFreqY: 1.25,
    wanderAmp: 0.045,
    zDrag: 0.0,
  },
  // Row 2 — 2 Wingmen
  {
    row: 1,
    parentIndices: [0],
    offset: new THREE.Vector3(-1.46, 0.66, -1.35),
    wingspan: 1.88,
    stiffness: 88,
    damping: 10.8,
    phaseOffset: 0.34,
    flapRateMul: 1.04,
    wanderFreqX: 1.12,
    wanderFreqY: 1.48,
    wanderAmp: 0.085,
    zDrag: 0.055,
  },
  {
    row: 1,
    parentIndices: [0],
    offset: new THREE.Vector3(1.46, 0.66, -1.35),
    wingspan: 1.88,
    stiffness: 88,
    damping: 10.8,
    phaseOffset: 0.63,
    flapRateMul: 0.97,
    wanderFreqX: 1.04,
    wanderFreqY: 1.37,
    wanderAmp: 0.085,
    zDrag: 0.055,
  },
  // Row 3 — 3 Trailing birds
  {
    row: 2,
    parentIndices: [1],
    offset: new THREE.Vector3(-1.38, 0.64, -1.35),
    wingspan: 1.72,
    stiffness: 56,
    damping: 8.6,
    phaseOffset: 0.16,
    flapRateMul: 1.06,
    wanderFreqX: 1.26,
    wanderFreqY: 1.54,
    wanderAmp: 0.115,
    zDrag: 0.085,
  },
  {
    row: 2,
    parentIndices: [1, 2],
    offset: new THREE.Vector3(0.0, 0.80, -1.42),
    wingspan: 1.72,
    stiffness: 52,
    damping: 8.3,
    phaseOffset: 0.81,
    flapRateMul: 0.95,
    wanderFreqX: 0.88,
    wanderFreqY: 1.62,
    wanderAmp: 0.105,
    zDrag: 0.095,
  },
  {
    row: 2,
    parentIndices: [2],
    offset: new THREE.Vector3(1.38, 0.64, -1.35),
    wingspan: 1.72,
    stiffness: 56,
    damping: 8.6,
    phaseOffset: 0.49,
    flapRateMul: 1.03,
    wanderFreqX: 1.19,
    wanderFreqY: 1.43,
    wanderAmp: 0.115,
    zDrag: 0.085,
  },
];

/**
 * Subtle translucent wind wisps rushing past from front (+Z) to back (-Z)
 * to sell the feeling of soaring forward through open sky.
 */
function createWindWisps(count = 26) {
  const geo = new THREE.CylinderGeometry(0.008, 0.014, 1.0, 5, 1, true);
  geo.rotateX(Math.PI / 2); // Align along Z axis
  const mat = new THREE.MeshBasicMaterial({
    color: 0xeaf7ff,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const wisps = [];
  for (let i = 0; i < count; i++) {
    // Deterministic spread across sky box around the flock
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const s2 = Math.sin(i * 78.233 + 1.7) * 43758.5453;
    const r2 = s2 - Math.floor(s2);
    const s3 = Math.sin(i * 39.425 + 4.3) * 43758.5453;
    const r3 = s3 - Math.floor(s3);

    wisps.push({
      x: (r1 * 2 - 1) * 7.2,
      y: (r2 * 2 - 1) * 4.4,
      z: (r3 * 2 - 1) * 6.5,
      speed: 7.5 + r1 * 5.0,
      length: 0.9 + r2 * 1.4,
    });
  }

  const dummy = new THREE.Object3D();

  const update = (dt, lateralShiftX, lateralShiftY) => {
    for (let i = 0; i < count; i++) {
      const w = wisps[i];
      w.z -= w.speed * dt;
      w.x -= lateralShiftX * dt * 0.25;
      w.y -= lateralShiftY * dt * 0.25;

      if (w.z < -7.5) {
        w.z += 14.0;
      }
      if (w.x > 7.5) w.x -= 15.0;
      if (w.x < -7.5) w.x += 15.0;
      if (w.y > 4.6) w.y -= 9.2;
      if (w.y < -4.6) w.y += 9.2;

      // Fade scale smoothly near front/back edges so wisps don't pop
      const edgeFade = clamp(1.0 - Math.abs(w.z + 0.5) / 7.0, 0.0, 1.0);
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(edgeFade, edgeFade, w.length * edgeFade);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  update(0.016, 0, 0);
  return { mesh, update };
}

/**
 * Loads the animated low-poly bird GLB and constructs a 6-bird (1-2-3) front-facing
 * V-formation flying flock that banks, pitches, and flaps smoothly in response to the cursor.
 */
export async function loadBirdFlockActor(url, camera) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);

  const template = gltf.scene;
  template.updateMatrixWorld(true);

  // Measure template bounds to normalize wingspan = 1.0 and center at (0,0,0)
  const rawBox = new THREE.Box3().setFromObject(template);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const normScale = 1.0 / Math.max(rawSize.x, 0.001);

  const flapClip = gltf.animations[0] || null;
  const clipDuration = flapClip ? Math.max(flapClip.duration, 0.1) : 5.0;

  // Root actor group + camera-aligned sky frame (+Z points directly at camera)
  const rootGroup = new THREE.Group();
  const flockFrame = new THREE.Group();
  flockFrame.quaternion.copy(camera.quaternion);
  rootGroup.add(flockFrame);

  // Subtle rushing air wisps for forward-flight parallax
  const wind = createWindWisps(26);
  flockFrame.add(wind.mesh);

  // Spawn all 6 birds (1 lead + 2 middle + 3 rear)
  const birds = BIRD_SPECS.map((spec, idx) => {
    const holder = new THREE.Group();
    const modelWrap = new THREE.Group();

    const birdScene = cloneSkinnedHierarchy(template);
    birdScene.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mat = obj.material.clone();
        mat.side = THREE.DoubleSide;
        if ('roughness' in mat) mat.roughness = 0.56;
        if ('metalness' in mat) mat.metalness = 0.0;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.65;
        obj.material = mat;
        obj.frustumCulled = false;
      }
    });

    birdScene.scale.setScalar(normScale);
    birdScene.position.set(
      -rawCenter.x * normScale,
      -rawCenter.y * normScale,
      -rawCenter.z * normScale
    );

    modelWrap.scale.setScalar(spec.wingspan);
    modelWrap.add(birdScene);
    holder.add(modelWrap);
    flockFrame.add(holder);

    let mixer = null;
    let action = null;
    if (flapClip) {
      mixer = new THREE.AnimationMixer(birdScene);
      action = mixer.clipAction(flapClip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();
      // Start each bird at a distinct phase so the flock flaps organically
      mixer.setTime(spec.phaseOffset * clipDuration);
    }

    return {
      idx,
      spec,
      holder,
      modelWrap,
      mixer,
      action,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      prevVel: new THREE.Vector3(),
      smoothAccelX: 0,
      smoothVelX: 0,
      smoothVelY: 0,
      roll: 0,
      pitch: 0.14,
      yaw: 0,
      flapPhase: spec.phaseOffset,
      flapSpeed: 8.4 * spec.flapRateMul,
    };
  });

  const cursorTargetLocal = new THREE.Vector3(0, 0, 0);
  const invFlockMat = new THREE.Matrix4();
  const tmpTarget = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  let elapsed = 0;

  const computeRestPositions = (anchorX = 0, anchorY = 0) => {
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const { parentIndices, offset } = b.spec;
      if (!parentIndices) {
        b.pos.set(anchorX + offset.x, anchorY + offset.y, offset.z);
      } else if (parentIndices.length === 1) {
        b.pos.copy(birds[parentIndices[0]].pos).add(offset);
      } else {
        b.pos
          .copy(birds[parentIndices[0]].pos)
          .add(birds[parentIndices[1]].pos)
          .multiplyScalar(0.5)
          .add(offset);
      }
      b.vel.set(0, 0, 0);
      b.prevVel.set(0, 0, 0);
      b.smoothAccelX = 0;
      b.smoothVelX = 0;
      b.smoothVelY = 0;
      b.roll = 0;
      b.pitch = 0.14;
      b.yaw = 0;
      b.holder.position.copy(b.pos);
      b.holder.rotation.set(b.pitch, b.yaw, b.roll);
    }
  };

  computeRestPositions(0, 0);

  const actor = {
    group: rootGroup,

    setResponsiveScale(aspect) {
      // Ensure full 1-2-3 V-formation fits comfortably on both widescreen and mobile portrait
      const s = aspect < 1.15 ? clamp(aspect / 1.15, 0.46, 1.0) : 1.0;
      flockFrame.scale.setScalar(s);
    },

    placeAtWorldCenter(worldCenter) {
      flockFrame.position.copy(worldCenter);
      flockFrame.quaternion.copy(camera.quaternion);
      cursorTargetLocal.set(0, 0, 0);
      computeRestPositions(0, 0);
      rootGroup.updateMatrixWorld(true);
    },

    setTargetWorld(worldPos) {
      rootGroup.updateMatrixWorld(true);
      invFlockMat.copy(flockFrame.matrixWorld).invert();
      tmpVec.copy(worldPos).applyMatrix4(invFlockMat);
      cursorTargetLocal.set(
        clamp(tmpVec.x, -5.2, 5.2),
        clamp(tmpVec.y, -3.1, 3.1),
        0
      );
    },

    giveEntranceImpulse() {
      // Graceful swoop-in bank from slightly lower-left so the V-flock immediately feels airborne
      birds[0].vel.set(3.2, 2.4, 0.6);
      birds[1].vel.set(1.8, 1.5, -0.4);
      birds[2].vel.set(2.2, 1.2, -0.4);
      birds[3].vel.set(0.8, 0.9, -0.8);
      birds[4].vel.set(1.0, 0.8, -0.8);
      birds[5].vel.set(1.1, 0.7, -0.8);
    },

    update(dt) {
      const safeDt = Math.min(dt, 0.04);
      elapsed += safeDt;

      // Substep spring physics twice per frame for crisp stability even on sharp whips
      const subSteps = 2;
      const subDt = safeDt / subSteps;

      for (let step = 0; step < subSteps; step++) {
        for (let i = 0; i < birds.length; i++) {
          const b = birds[i];
          const s = b.spec;

          // 1. Compute spring target from cursor (Row 1) or preceding row's birds (Row 2 & 3)
          if (!s.parentIndices) {
            tmpTarget.set(
              cursorTargetLocal.x + s.offset.x,
              cursorTargetLocal.y + s.offset.y,
              s.offset.z
            );
          } else if (s.parentIndices.length === 1) {
            tmpTarget.copy(birds[s.parentIndices[0]].pos).add(s.offset);
          } else {
            tmpTarget
              .copy(birds[s.parentIndices[0]].pos)
              .add(birds[s.parentIndices[1]].pos)
              .multiplyScalar(0.5)
              .add(s.offset);
          }

          // Subtle organic air-current wander so the flock breathes even at rest
          tmpTarget.x += Math.sin(elapsed * s.wanderFreqX + i * 1.9) * s.wanderAmp;
          tmpTarget.y += Math.cos(elapsed * s.wanderFreqY + i * 2.4) * s.wanderAmp * 0.8;

          // Trailing birds drop back slightly in Z during fast lateral/vertical maneuvers
          if (s.zDrag > 0) {
            const leadSpeed = birds[0].vel.length();
            tmpTarget.z -= clamp(leadSpeed * s.zDrag, 0, 0.75);
          }

          // Spring-damper integration
          const ax = (tmpTarget.x - b.pos.x) * s.stiffness - b.vel.x * s.damping;
          const ay = (tmpTarget.y - b.pos.y) * s.stiffness - b.vel.y * s.damping;
          const az = (tmpTarget.z - b.pos.z) * (s.stiffness * 0.75) - b.vel.z * (s.damping * 0.92);

          b.vel.x += ax * subDt;
          b.vel.y += ay * subDt;
          b.vel.z += az * subDt;

          // Safety clamp against extreme cursor teleportation
          const maxSpd = 26;
          const spdSq = b.vel.lengthSq();
          if (spdSq > maxSpd * maxSpd) {
            b.vel.multiplyScalar(maxSpd / Math.sqrt(spdSq));
          }

          b.pos.addScaledVector(b.vel, subDt);
        }
      }

      // 2. Update aerodynamic banking, pitching, yawing, and reactive wing-flapping per bird
      const smoothAlpha = Math.min(11 * safeDt, 1);

      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const s = b.spec;

        const instAccelX = (b.vel.x - b.prevVel.x) / Math.max(safeDt, 0.001);
        b.prevVel.copy(b.vel);

        b.smoothVelX += (b.vel.x - b.smoothVelX) * smoothAlpha;
        b.smoothVelY += (b.vel.y - b.smoothVelY) * smoothAlpha;
        b.smoothAccelX += (instAccelX - b.smoothAccelX) * Math.min(8 * safeDt, 1);

        // Wing-flap playback speed speeds up when climbing or maneuvering rapidly, slows into a glide on descent
        const lateralEffort = Math.hypot(b.smoothVelX, Math.max(0, b.smoothVelY));
        const climbBoost = clamp(b.smoothVelY * 1.15, -3.2, 5.2);
        const speedBoost = clamp(lateralEffort * 0.55, 0, 5.5);
        const targetFlapRate = clamp((8.4 + climbBoost + speedBoost) * s.flapRateMul, 4.4, 16.5);
        b.flapSpeed += (targetFlapRate - b.flapSpeed) * Math.min(6 * safeDt, 1);

        if (b.mixer) {
          b.mixer.update(safeDt * b.flapSpeed);
          b.flapPhase = (b.flapPhase + (safeDt * b.flapSpeed) / clipDuration) % 1.0;
        }

        // Aerodynamic wingbeat bob: slight upward lift on the downstroke!
        // In the GLB clip, downstroke peaks around phase ~0.50..0.75
        const flapBobY = Math.sin((b.flapPhase - 0.35) * Math.PI * 2) * 0.068;
        const flapPitchPulse = Math.cos((b.flapPhase - 0.35) * Math.PI * 2) * 0.032;

        // Aerodynamic angles (bird faces +Z toward camera):
        //  - Moving right (+X) banks the bird's +X wing down (-rotZ) and yaws nose gently right (+rotY)
        //  - Climbing (+Y) pitches beak up (-rotX); diving (-Y) pitches beak down (+rotX)
        //  - Base slight downward tilt (+0.14 rad ≈ 8°) shows both front face/beak and sleek upper wings
        const targetRoll = clamp(
          -(b.smoothVelX * 0.072 + b.smoothAccelX * 0.011),
          -0.88,
          0.88
        );
        const targetPitch = clamp(
          0.14 - b.smoothVelY * 0.068 + flapPitchPulse,
          -0.52,
          0.62
        );
        const targetYaw = clamp(b.smoothVelX * 0.042, -0.45, 0.45);

        const rotAlpha = Math.min(12 * safeDt, 1);
        b.roll += (targetRoll - b.roll) * rotAlpha;
        b.pitch += (targetPitch - b.pitch) * rotAlpha;
        b.yaw += (targetYaw - b.yaw) * rotAlpha;

        b.holder.position.set(b.pos.x, b.pos.y + flapBobY, b.pos.z);
        b.holder.rotation.set(b.pitch, b.yaw, b.roll, 'YXZ');
      }

      // 3. Advance subtle sky wind streaks
      wind.update(safeDt, birds[0].smoothVelX, birds[0].smoothVelY);
    },

    getSplashAnchor(outVec) {
      rootGroup.updateMatrixWorld(true);
      return birds[0].holder.getWorldPosition(outVec);
    },
  };

  actor.setResponsiveScale(window.innerWidth / Math.max(window.innerHeight, 1));
  return actor;
}
