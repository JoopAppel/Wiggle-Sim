import * as THREE from '../vendor/three.module.min.js';

/**
 * Builds a single glossy stylized 3D teardrop mesh (matching the 💦 droplet silhouette).
 */
function createDropletGeometry() {
  const profile = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let r;
    if (t < 0.72) {
      const u = t / 0.72;
      r = 0.27 * Math.pow(u, 1.28);
    } else {
      const u = (t - 0.72) / 0.28;
      r = 0.27 * Math.sqrt(Math.max(0, 1 - u * u));
    }
    const y = t * 0.92;
    profile.push(new THREE.Vector2(r, y));
  }

  const geom = new THREE.LatheGeometry(profile, 32);

  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const bend = Math.sin((y / 0.92) * Math.PI) * 0.045;
    pos.setX(i, pos.getX(i) + bend);
  }
  geom.computeVertexNormals();
  return geom;
}

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c;
}

/**
 * Creates the 3-droplet glossy blue splash easter egg triggered by shaking the banana fast.
 */
export function createDropletSplash() {
  const group = new THREE.Group();
  group.name = 'droplet-splash';
  group.visible = false;

  const geometry = createDropletGeometry();
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0.0, 0.36, 1.0),
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
    sheen: 1.0,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color(0xffffff),
    emissive: new THREE.Color(0.0, 0.24, 1.0),
    emissiveIntensity: 0.34,
  });

  // 3 fanned droplets bursting outward toward upper-right / right from the banana's blossom tip
  const specs = [
    {
      basePos: new THREE.Vector3(0.02, 0.34, 0.08),
      rotZ: -0.58,
      rotX: -0.14,
      inDelay: 0,
      outDelay: 1400,
      targetScale: 1.0,
      drift: new THREE.Vector3(0.55, 0.52, 0.14),
    },
    {
      basePos: new THREE.Vector3(0.28, 0.04, 0.14),
      rotZ: -1.16,
      rotX: 0.04,
      inDelay: 50,
      outDelay: 1450,
      targetScale: 1.4,
      drift: new THREE.Vector3(0.88, 0.12, 0.18),
    },
    {
      basePos: new THREE.Vector3(0.14, -0.28, 0.06),
      rotZ: -1.72,
      rotX: 0.16,
      inDelay: 100,
      outDelay: 1500,
      targetScale: 1.55,
      drift: new THREE.Vector3(0.62, -0.44, 0.1),
    },
  ];

  const droplets = specs.map((spec) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(spec.basePos);
    mesh.rotation.set(spec.rotX, 0, spec.rotZ);
    mesh.scale.setScalar(0.001);
    group.add(mesh);
    return { mesh, spec };
  });

  group.scale.setScalar(0.46);

  let active = false;
  let startTimeMs = 0;
  let lastTriggerMs = -10000;
  const cooldownMs = 4500;
  const inDurationMs = 350;
  const outDurationMs = 320;

  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();

  return {
    group,

    canTrigger(nowMs) {
      return nowMs - lastTriggerMs >= cooldownMs;
    },

    /**
     * Spawns the 3 droplets cleanly right beside the banana's blossom tip in camera-aligned space
     * so they burst reliably outward regardless of instantaneous whip angle.
     */
    trigger(tipWorldPos, camera, nowMs) {
      if (nowMs - lastTriggerMs < cooldownMs) return false;

      active = true;
      startTimeMs = nowMs;
      lastTriggerMs = nowMs;
      group.visible = true;

      camera.matrixWorld.extractBasis(camRight, camUp, new THREE.Vector3());

      // Spawn tightly beside the banana's lower-right blossom tip
      group.position
        .copy(tipWorldPos)
        .addScaledVector(camRight, 0.42)
        .addScaledVector(camUp, 0.12);
      group.position.z += 0.22;

      group.lookAt(camera.position);
      group.rotateX(-0.2);

      droplets.forEach(({ mesh, spec }) => {
        mesh.position.copy(spec.basePos);
        mesh.scale.setScalar(0.001);
      });

      return true;
    },

    setPrecompileVisible(visible) {
      group.visible = visible;
      droplets.forEach(({ mesh }) => {
        mesh.scale.setScalar(visible ? 0.01 : 0.001);
      });
    },

    update(nowMs) {
      if (!active) return;

      const elapsed = nowMs - startTimeMs;
      let anyVisible = false;

      for (let i = 0; i < droplets.length; i++) {
        const { mesh, spec } = droplets[i];

        let s = 0;
        let driftFactor = 0;

        if (elapsed < spec.inDelay) {
          s = 0.0001;
        } else if (elapsed < spec.inDelay + inDurationMs) {
          const p = (elapsed - spec.inDelay) / inDurationMs;
          s = spec.targetScale * easeOutCubic(p);
          driftFactor = easeOutCubic(p) * 0.55;
          anyVisible = true;
        } else if (elapsed < spec.outDelay) {
          const wobble = 1 + 0.06 * Math.sin(elapsed / 75 + 40 * i);
          s = spec.targetScale * wobble;
          const holdP =
            (elapsed - (spec.inDelay + inDurationMs)) /
            (spec.outDelay - (spec.inDelay + inDurationMs));
          driftFactor = 0.55 + holdP * 0.55;
          anyVisible = true;
        } else if (elapsed < spec.outDelay + outDurationMs) {
          const p = (elapsed - spec.outDelay) / outDurationMs;
          const wobble = 1 + 0.06 * Math.sin(elapsed / 75 + 40 * i);
          s = spec.targetScale * wobble * (1 - easeInCubic(p));
          driftFactor = 1.1 + p * 0.25;
          anyVisible = true;
        } else {
          s = 0.0001;
        }

        mesh.scale.setScalar(Math.max(0.0001, s));
        mesh.position.copy(spec.basePos).addScaledVector(spec.drift, driftFactor);
      }

      if (!anyVisible && elapsed > 1850) {
        active = false;
        group.visible = false;
      }
    },
  };
}
