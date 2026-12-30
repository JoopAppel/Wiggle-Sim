import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Per-layer physics personality (bottom -> top):
 *   0: Bottom Bun      (weighty anchor)
 *   1: Bottom Lettuce  (springy & fluttery)
 *   2: Patty + Cheese  (chunky mid-weight bounce)
 *   3: Tomato Slices   (lively slippery wobble)
 *   4: Top Lettuce     (light & wiggly)
 *   5: Top Sesame Bun  (tallest airborne pop & playful tilt)
 */
const LAYER_PROFILES = [
  { gapWeight: -2.25, yStiff: 115, yDamp: 11.8, xStiff: 135, xDamp: 13.0, tiltMul: 0.70, wobbleFreq: 6.4, squashMul: 0.90 },
  { gapWeight: -1.35, yStiff: 96,  yDamp: 9.8,  xStiff: 105, xDamp: 10.2, tiltMul: 1.15, wobbleFreq: 8.6, squashMul: 1.10 },
  { gapWeight: -0.45, yStiff: 108, yDamp: 11.2, xStiff: 120, xDamp: 11.5, tiltMul: 0.85, wobbleFreq: 6.9, squashMul: 1.00 },
  { gapWeight:  0.45, yStiff: 94,  yDamp: 9.6,  xStiff: 98,  xDamp: 9.8,  tiltMul: 1.18, wobbleFreq: 8.1, squashMul: 1.05 },
  { gapWeight:  1.35, yStiff: 84,  yDamp: 8.8,  xStiff: 88,  xDamp: 9.0,  tiltMul: 1.28, wobbleFreq: 9.4, squashMul: 1.15 },
  { gapWeight:  2.40, yStiff: 78,  yDamp: 8.4,  xStiff: 82,  xDamp: 8.6,  tiltMul: 1.10, wobbleFreq: 7.2, squashMul: 1.12 },
];

/**
 * Loads the 6-layer capped hamburger GLB and creates an interactive cartoon-physics
 * hamburger whose ingredients flubber vertically apart when moved and bounce cleanly
 * back into the exact assembled resting state.
 */
export async function loadHamburgerActor(url, camera) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);

  // Collect the 6 top-level layer nodes (each Blender layer with multiple material slots
  // imports as a Group containing exterior shell + solid top/bottom cap primitive Meshes).
  gltf.scene.updateMatrixWorld(true);
  const layerNodes = [...gltf.scene.children].filter((child) => {
    let hasMesh = false;
    child.traverse((o) => {
      if (o.isMesh) hasMesh = true;
    });
    return hasMesh;
  });
  layerNodes.sort((a, b) => a.position.y - b.position.y);

  // Compute overall assembled bounding box so closed burger sits centered & sized cleanly
  const totalBox = new THREE.Box3().setFromObject(gltf.scene);
  const totalSize = totalBox.getSize(new THREE.Vector3());
  const totalCenter = totalBox.getCenter(new THREE.Vector3());
  const baseNormScale = 2.85 / Math.max(totalSize.x, totalSize.z, 0.001);

  // Root actor + camera-aligned stage frame
  const rootGroup = new THREE.Group();
  const stageFrame = new THREE.Group();
  stageFrame.quaternion.copy(camera.quaternion);
  rootGroup.add(stageFrame);

  // Burger carrier tracks the cursor and leans slightly into motion
  const burgerCarrier = new THREE.Group();
  stageFrame.add(burgerCarrier);

  // Inner stack pivot holds a gentle flattering viewing angle (showing top sesame bun + all 6 side layers)
  const stackPivot = new THREE.Group();
  const BASE_PITCH = 0.22; // ~12.5° forward tilt toward viewer
  stackPivot.rotation.x = BASE_PITCH;
  stackPivot.scale.setScalar(baseNormScale);
  burgerCarrier.add(stackPivot);

  // Wrap each ingredient layer Group in its own transform pivot anchored at its exact assembled rest position
  const layers = layerNodes.map((layerNode, idx) => {
    const profile = LAYER_PROFILES[Math.min(idx, LAYER_PROFILES.length - 1)];
    const holder = new THREE.Group();
    const restPos = layerNode.position.clone().sub(totalCenter);
    holder.position.copy(restPos);

    // Move layer group to origin inside its holder so rotations & squash/stretch pivot around the slice center
    layerNode.position.set(0, 0, 0);
    layerNode.rotation.set(0, 0, 0);

    layerNode.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of mats) {
        if (!mat) continue;
        mat.side = THREE.DoubleSide;
        if ('metalness' in mat) mat.metalness = 0.0;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.62;
      }
    });

    holder.add(layerNode);
    stackPivot.add(holder);

    return {
      idx,
      profile,
      holder,
      restY: restPos.y,
      restX: restPos.x,
      restZ: restPos.z,
      // Dynamic offset state (all return cleanly to 0 at rest!)
      dy: 0,
      vy: 0,
      dx: 0,
      vx: 0,
      tiltX: 0,
      tiltVx: 0,
      tiltZ: 0,
      tiltVz: 0,
      twistY: 0,
      twistVy: 0,
      squash: 0,    // >0 stretches tall, <0 squashes wide
      squashVel: 0,
      wobblePhase: idx * 1.15,
    };
  });

  // Master burger motion state (in stageFrame local coordinates)
  const targetLocal = new THREE.Vector3(0, 0, 0);
  const burgerPos = new THREE.Vector3(0, 0, 0);
  const burgerVel = new THREE.Vector3(0, 0, 0);
  const prevBurgerVel = new THREE.Vector3(0, 0, 0);
  const burgerAccel = new THREE.Vector3(0, 0, 0);

  // Smooth motion-driven vertical separation envelope (0 = tightly stacked rest, 1 = fully exploded apart)
  let separationEnergy = 0;
  let carrierTiltX = 0;
  let carrierTiltZ = 0;
  let elapsed = 0;

  const invStageMat = new THREE.Matrix4();
  const tmpVec = new THREE.Vector3();

  const resetAllLayers = () => {
    burgerPos.set(0, 0, 0);
    burgerVel.set(0, 0, 0);
    prevBurgerVel.set(0, 0, 0);
    burgerAccel.set(0, 0, 0);
    separationEnergy = 0;
    carrierTiltX = 0;
    carrierTiltZ = 0;
    burgerCarrier.position.set(0, 0, 0);
    burgerCarrier.rotation.set(0, 0, 0);

    for (const l of layers) {
      l.dy = 0;
      l.vy = 0;
      l.dx = 0;
      l.vx = 0;
      l.tiltX = 0;
      l.tiltVx = 0;
      l.tiltZ = 0;
      l.tiltVz = 0;
      l.twistY = 0;
      l.twistVy = 0;
      l.squash = 0;
      l.squashVel = 0;
      l.holder.position.set(l.restX, l.restY, l.restZ);
      l.holder.rotation.set(0, 0, 0);
      l.holder.scale.set(1, 1, 1);
    }
  };

  const triggerPopImpulse = (strength = 1.0) => {
    separationEnergy = Math.max(separationEnergy, Math.min(1.0, 0.72 * strength));
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      const p = l.profile;
      const alt = i % 2 === 0 ? 1 : -1;
      l.vy += p.gapWeight * 2.4 * strength;
      l.tiltVz += alt * 1.6 * p.tiltMul * strength;
      l.tiltVx += -alt * 1.1 * p.tiltMul * strength;
      l.twistVy += alt * 1.3 * strength;
      l.squashVel += 1.4 * p.squashMul * strength;
    }
  };

  const actor = {
    group: rootGroup,

    setResponsiveScale(aspect) {
      // Reserve ample vertical room so exploded layers stay cleanly inside the viewport
      const s = aspect < 0.85 ? clamp(aspect / 0.85, 0.56, 1.0) : 1.0;
      stageFrame.scale.setScalar(s);
    },

    placeAtWorldCenter(worldCenter) {
      stageFrame.position.copy(worldCenter);
      stageFrame.quaternion.copy(camera.quaternion);
      targetLocal.set(0, 0, 0);
      resetAllLayers();
      rootGroup.updateMatrixWorld(true);
    },

    setTargetWorld(worldPos) {
      rootGroup.updateMatrixWorld(true);
      invStageMat.copy(stageFrame.matrixWorld).invert();
      tmpVec.copy(worldPos).applyMatrix4(invStageMat);
      targetLocal.set(
        clamp(tmpVec.x, -4.4, 4.4),
        clamp(tmpVec.y, -2.0, 2.0),
        0
      );
    },

    handlePointerDownWorld() {
      // Clicking/tapping pops the burger layers playfully apart in mid-air before bouncing back!
      triggerPopImpulse(1.05);
    },

    giveEntranceImpulse() {
      // Fun welcome bounce showing off the vertical layer flubber on selection, then settling cleanly
      triggerPopImpulse(0.92);
    },

    update(dt) {
      const safeDt = Math.min(dt, 0.04);
      elapsed += safeDt;

      // Substep 2x for snappy spring stability & crisp non-penetration slap-back collisions
      const subSteps = 2;
      const subDt = safeDt / subSteps;

      for (let step = 0; step < subSteps; step++) {
        // 1. Move master burger carrier toward cursor via spring-damper
        const masterStiff = 175;
        const masterDamp = 18.0;
        const ax = (targetLocal.x - burgerPos.x) * masterStiff - burgerVel.x * masterDamp;
        const ay = (targetLocal.y - burgerPos.y) * masterStiff - burgerVel.y * masterDamp;

        prevBurgerVel.copy(burgerVel);
        burgerVel.x += ax * subDt;
        burgerVel.y += ay * subDt;

        const maxSpd = 24;
        const spdSq = burgerVel.lengthSq();
        if (spdSq > maxSpd * maxSpd) {
          burgerVel.multiplyScalar(maxSpd / Math.sqrt(spdSq));
        }
        burgerPos.addScaledVector(burgerVel, subDt);

        burgerAccel.set(
          (burgerVel.x - prevBurgerVel.x) / Math.max(subDt, 0.0005),
          (burgerVel.y - prevBurgerVel.y) / Math.max(subDt, 0.0005),
          0
        );

        // 2. Drive vertical separation envelope from burger speed & acceleration
        const speed = burgerVel.length();
        const accelMag = burgerAccel.length();
        const motionDrive = clamp(speed * 0.24 + accelMag * 0.015, 0, 1.35);

        if (motionDrive > separationEnergy) {
          // Fast reactive expansion as soon as the burger moves!
          separationEnergy += (Math.min(motionDrive, 1.25) - separationEnergy) * Math.min(18 * subDt, 1);
        } else {
          // Smooth decay back toward 0 when movement slows/stops so layers return cleanly to rest
          separationEnergy += (motionDrive - separationEnergy) * Math.min(3.6 * subDt, 1);
        }
        if (separationEnergy < 0.002 && speed < 0.02) {
          separationEnergy = 0;
        }

        // Subtle whole-burger lean into movement
        const desiredCarrierTiltZ = clamp(-burgerVel.x * 0.028, -0.34, 0.34);
        const desiredCarrierTiltX = clamp(burgerVel.y * 0.022, -0.26, 0.26);
        carrierTiltZ += (desiredCarrierTiltZ - carrierTiltZ) * Math.min(12 * subDt, 1);
        carrierTiltX += (desiredCarrierTiltX - carrierTiltX) * Math.min(12 * subDt, 1);

        // 3. Simulate each of the 6 burger ingredients independently!
        // Maximum vertical gap spacing between adjacent layers in model-local units (~0.36..0.44 per step)
        const baseStepGap = 0.36 * separationEnergy;

        for (let i = 0; i < layers.length; i++) {
          const l = layers[i];
          const p = l.profile;
          const alt = i % 2 === 0 ? 1 : -1;

          // Target vertical spread from center + flutter wave while airborne
          const flutterY =
            separationEnergy > 0.02
              ? Math.sin(elapsed * p.wobbleFreq + l.wobblePhase) * 0.065 * separationEnergy
              : 0;
          const targetDy = p.gapWeight * baseStepGap + flutterY;

          // Vertical spring + direct inertial whip from cursor vertical acceleration!
          // (Top layers lag behind downward jerks & pop higher; bottom layers lag upward jerks)
          const inertiaKickY = -burgerAccel.y * (0.0022 + i * 0.00085);
          const ayLayer = (targetDy - l.dy) * p.yStiff - l.vy * p.yDamp + inertiaKickY;
          l.vy += ayLayer * subDt;
          l.dy += l.vy * subDt;

          // Horizontal lag/flubber shear while separated (always returns to 0 at rest!)
          const swayX =
            separationEnergy > 0.02
              ? Math.sin(elapsed * (p.wobbleFreq * 0.85) + l.wobblePhase * 1.4) * 0.045 * separationEnergy
              : 0;
          const inertiaKickX = -burgerAccel.x * (0.0014 + i * 0.00095) * (0.35 + separationEnergy * 0.9);
          const axLayer = (swayX - l.dx) * p.xStiff - l.vx * p.xDamp + inertiaKickX;
          l.vx += axLayer * subDt;
          l.dx += l.vx * subDt;
          l.dx = clamp(l.dx, -0.52, 0.52);

          // Playful flubber tilt & wobble in Z (side roll) and X (front-back pitch)
          const activeTiltZ =
            alt * Math.sin(elapsed * p.wobbleFreq + l.wobblePhase) * 0.14 * separationEnergy * p.tiltMul -
            burgerVel.x * 0.016 * (0.3 + separationEnergy) * p.tiltMul;
          const activeTiltX =
            -alt * Math.cos(elapsed * (p.wobbleFreq * 0.9) + l.wobblePhase) * 0.10 * separationEnergy * p.tiltMul +
            burgerVel.y * 0.012 * (0.3 + separationEnergy) * p.tiltMul;

          const tiltStiff = 88;
          const tiltDamp = 9.8;
          l.tiltVz += ((activeTiltZ - l.tiltZ) * tiltStiff - l.tiltVz * tiltDamp) * subDt;
          l.tiltZ = clamp(l.tiltZ + l.tiltVz * subDt, -0.46, 0.46);

          l.tiltVx += ((activeTiltX - l.tiltX) * tiltStiff - l.tiltVx * tiltDamp) * subDt;
          l.tiltX = clamp(l.tiltX + l.tiltVx * subDt, -0.38, 0.38);

          // Subtle playful Y-axis wiggle twist while airborne, settling strictly back to 0 at rest
          const activeTwistY =
            alt * Math.sin(elapsed * (p.wobbleFreq * 0.72) + l.wobblePhase) * 0.16 * separationEnergy;
          l.twistVy += ((activeTwistY - l.twistY) * 72 - l.twistVy * 8.8) * subDt;
          l.twistY = clamp(l.twistY + l.twistVy * subDt, -0.42, 0.42);

          // Volume-preserving squash & stretch oscillator
          const targetSquash = clamp(l.vy * 0.032, -0.14, 0.16) * p.squashMul;
          l.squashVel += ((targetSquash - l.squash) * 140 - l.squashVel * 12.5) * subDt;
          l.squash = clamp(l.squash + l.squashVel * subDt, -0.22, 0.22);
        }

        // 4. Enforce non-penetration order from bottom to top so closing layers slap & squish instead of clipping!
        for (let i = 1; i < layers.length; i++) {
          const lower = layers[i - 1];
          const upper = layers[i];
          const lowerY = lower.restY + lower.dy;
          const upperY = upper.restY + upper.dy;
          const minY = lowerY + (upper.restY - lower.restY); // Exact zero-gap contact!

          if (upperY < minY) {
            const pen = minY - upperY;
            // Push upper back up slightly & lower slightly down (bottom bun stays mostly anchored)
            const lowerShare = i === 1 ? 0.22 : 0.38;
            lower.dy -= pen * lowerShare;
            upper.dy += pen * (1 - lowerShare);

            // Convert slap-back impact velocity into juicy rubber squash + gentle damped rebound!
            const relVy = upper.vy - lower.vy;
            if (relVy < 0) {
              const impact = Math.min(-relVy, 8.0);
              const bounce = 0.22;
              const avgVy = lower.vy * (1 - lowerShare) + upper.vy * lowerShare;
              lower.vy = avgVy - impact * bounce * lowerShare;
              upper.vy = avgVy + impact * bounce * (1 - lowerShare);

              // Squish both colliding slices chubby on impact!
              lower.squashVel -= impact * 0.42 * lower.profile.squashMul;
              upper.squashVel -= impact * 0.48 * upper.profile.squashMul;
            }
          }
        }
      }

      // 5. Apply transforms to Three.js scene graph
      burgerCarrier.position.copy(burgerPos);
      burgerCarrier.rotation.set(carrierTiltX, 0, carrierTiltZ);

      for (let i = 0; i < layers.length; i++) {
        const l = layers[i];
        l.holder.position.set(l.restX + l.dx, l.restY + l.dy, l.restZ);
        l.holder.rotation.set(l.tiltX, l.twistY, l.tiltZ);

        // Volume-preserving squash & stretch
        const sY = clamp(1.0 + l.squash, 0.78, 1.24);
        const sXZ = 1.0 / Math.sqrt(sY);
        l.holder.scale.set(sXZ, sY, sXZ);
      }
    },

    getSplashAnchor(outVec) {
      rootGroup.updateMatrixWorld(true);
      const topBun = layers[layers.length - 1];
      return topBun ? topBun.holder.getWorldPosition(outVec) : burgerCarrier.getWorldPosition(outVec);
    },
  };

  actor.setResponsiveScale(window.innerWidth / Math.max(window.innerHeight, 1));
  return actor;
}
