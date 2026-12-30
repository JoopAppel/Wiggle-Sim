import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function createRng(seed = 1995) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates the retro 90's transparent printed back-wall graphic ("WATER GAME" + splash icons)
 * inspired by classic handheld arcade water toys.
 */
function createRetroBackDecalTexture() {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Subtle translucent aqua-tinted water gradient on the back acrylic sheet
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(190, 245, 255, 0.20)');
  grad.addColorStop(0.55, 'rgba(140, 228, 255, 0.14)');
  grad.addColorStop(1, 'rgba(90, 200, 240, 0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle 90's water-splash / bubble-star decal graphics around the background
  const drawSplash = (cx, cy, r) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawSplash(w * 0.18, h * 0.32, 34);
  drawSplash(w * 0.82, h * 0.31, 38);
  drawSplash(w * 0.22, h * 0.54, 28);
  drawSplash(w * 0.78, h * 0.56, 30);
  drawSplash(w * 0.50, h * 0.42, 42);

  // Subtle retro bubble circles
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  for (const [bx, by, br] of [
    [0.34, 0.26, 18],
    [0.67, 0.25, 14],
    [0.14, 0.68, 22],
    [0.86, 0.70, 20],
    [0.36, 0.64, 15],
    [0.64, 0.66, 17],
  ]) {
    ctx.beginPath();
    ctx.arc(w * bx, h * by, br, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Injects real-time flubbering tail & body swim deformation into each fish's material
 * (nose at x = +0.5 stays anchored; body/tail toward x = -0.5 waves and flubbers smoothly!).
 */
function enhanceFishMaterial(origMat, uniforms, cacheTag) {
  const mat = origMat.clone();
  mat.side = THREE.DoubleSide;
  if ('roughness' in mat) mat.roughness = Math.min(mat.roughness ?? 0.35, 0.34);
  if ('envMapIntensity' in mat) mat.envMapIntensity = 0.78;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwimPhase = uniforms.uSwimPhase;
    shader.uniforms.uFlubber = uniforms.uFlubber;
    shader.uniforms.uTurnBend = uniforms.uTurnBend;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSwimPhase;
        uniform float uFlubber;
        uniform float uTurnBend;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float tailT = clamp((0.42 - transformed.x) / 0.92, 0.0, 1.0);
        float flex = tailT * tailT;
        float waveZ = sin(uSwimPhase - tailT * 4.8) * uFlubber * flex * 0.28;
        float waveY = cos(uSwimPhase * 0.72 - tailT * 3.4) * uFlubber * flex * 0.06;
        transformed.z += waveZ + uTurnBend * flex * 0.26;
        transformed.y += waveY;`
      );
  };
  mat.customProgramCacheKey = () => `water-fish-flubber-${cacheTag}`;
  return mat;
}

/**
 * Builds the iconic 90's handheld neon-lime green plastic casing, white top stopper plug,
 * crystal-clear acrylic water chamber, bottom water-jet nozzles, and twin sunny-yellow push buttons!
 */
function buildWaterToyCasing() {
  const group = new THREE.Group();

  // Classic 90's glossy lime-green ABS toy plastic
  const greenPlasticMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0cb81c'),
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.65,
  });

  // Chunky sunny-yellow push button plastic
  const yellowBtnMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffae00'),
    roughness: 0.22,
    metalness: 0.02,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.7,
  });

  // Matte white rubber water stopper plug on the top lid
  const whitePlugMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f4f6f2'),
    roughness: 0.45,
    metalness: 0.0,
    clearcoat: 0.2,
  });

  // Crystal-clear acrylic wall material (transparent glossy shell)
  const acrylicMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8fbff'),
    roughness: 0.08,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    envMapIntensity: 1.35,
  });

  // Crisp glossy acrylic corner/edge trim material
  const acrylicEdgeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    envMapIntensity: 1.4,
  });

  // Generous clear water tank coordinates with a slimmer bottom base for maximum water space
  const tankW = 3.92;
  const tankH = 4.12;
  const tankD = 1.18;
  const tankBottomY = -1.52;
  const tankTopY = tankBottomY + tankH; // +2.60
  const tankCenterY = (tankBottomY + tankTopY) * 0.5; // +0.54

  // 1. Slimmer trapezoidal neon-green base (y = -2.42 .. -1.50)
  const baseShape = new THREE.Shape();
  const bwTop = 2.16;
  const bwBot = 2.34;
  const bh = 0.92;
  const r = 0.18;
  baseShape.moveTo(-bwBot + r, 0);
  baseShape.lineTo(bwBot - r, 0);
  baseShape.quadraticCurveTo(bwBot, 0, bwBot - 0.02, r);
  baseShape.lineTo(bwTop + 0.02, bh - r);
  baseShape.quadraticCurveTo(bwTop, bh, bwTop - r, bh);
  baseShape.lineTo(-bwTop + r, bh);
  baseShape.quadraticCurveTo(-bwTop, bh, -bwTop - 0.02, bh - r);
  baseShape.lineTo(-bwBot + 0.02, r);
  baseShape.quadraticCurveTo(-bwBot, 0, -bwBot + r, 0);

  const baseDepth = 1.32;
  const baseGeom = new THREE.ExtrudeGeometry(baseShape, {
    depth: baseDepth,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.09,
    bevelSegments: 5,
    curveSegments: 16,
  });
  baseGeom.translate(0, tankBottomY - bh + 0.02, -baseDepth / 2);
  const baseMesh = new THREE.Mesh(baseGeom, greenPlasticMat);
  group.add(baseMesh);

  // Inner raised lip cradle around the bottom of the acrylic tank
  const cradleMesh = new THREE.Mesh(
    new THREE.BoxGeometry(tankW + 0.24, 0.18, tankD + 0.24),
    greenPlasticMat
  );
  cradleMesh.position.set(0, tankBottomY - 0.03, 0);
  group.add(cradleMesh);

  // 2. Sleek rounded bright neon-green top cap/lid
  const lidShape = new THREE.Shape();
  const lw = 2.16;
  const ld = 0.72;
  const lr = 0.34;
  lidShape.moveTo(-lw + lr, -ld);
  lidShape.lineTo(lw - lr, -ld);
  lidShape.quadraticCurveTo(lw, -ld, lw, -ld + lr);
  lidShape.lineTo(lw, ld - lr);
  lidShape.quadraticCurveTo(lw, ld, lw - lr, ld);
  lidShape.lineTo(-lw + lr, ld);
  lidShape.quadraticCurveTo(-lw, ld, -lw, ld - lr);
  lidShape.lineTo(-lw, -ld + lr);
  lidShape.quadraticCurveTo(-lw, -ld, -lw + lr, -ld);

  const lidGeom = new THREE.ExtrudeGeometry(lidShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 5,
    curveSegments: 20,
  });
  lidGeom.rotateX(Math.PI / 2);
  const lidMesh = new THREE.Mesh(lidGeom, greenPlasticMat);
  lidMesh.position.set(0, tankTopY + 0.18, 0);
  group.add(lidMesh);

  // Cute white rubber water-filler stopper plug on top-right of lid
  const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 24), whitePlugMat);
  stopper.position.set(1.26, tankTopY + 0.25, 0.04);
  group.add(stopper);

  // 3. Twin molded button collars & chunky sunny-yellow push buttons centered in the slimmer base
  const btnY = tankBottomY - bh * 0.50;
  const btnFrontZ = baseDepth / 2 + 0.11;
  const btnX = 1.18;

  const makeButtonUnit = (sideX, name) => {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.42, 0.20, 24),
      greenPlasticMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(sideX, btnY, btnFrontZ - 0.02);
    group.add(collar);

    const btnGroup = new THREE.Group();
    btnGroup.position.set(sideX, btnY, btnFrontZ + 0.16);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.27, 0.38, 28),
      yellowBtnMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.name = name;
    btnGroup.add(barrel);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      yellowBtnMat
    );
    cap.rotation.x = Math.PI / 2;
    cap.scale.set(1, 0.32, 1);
    cap.position.z = 0.18;
    cap.name = name;
    btnGroup.add(cap);

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.15, 1.0),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.set(0, 0, 0.05);
    hitBox.name = name;
    btnGroup.add(hitBox);

    group.add(btnGroup);
    return {
      group: btnGroup,
      hitMesh: hitBox,
      restZ: btnFrontZ + 0.16,
      pressed: false,
      depress: 0,
    };
  };

  const leftButton = makeButtonUnit(-btnX, 'water-btn-left');
  const rightButton = makeButtonUnit(btnX, 'water-btn-right');

  // 4. Two clear molded bottom jet nozzles inside the water tank floor
  const nozzleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c8f4ff'),
    roughness: 0.18,
    transparent: true,
    opacity: 0.55,
    clearcoat: 1.0,
  });
  for (const nx of [-1.18, 1.18]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.15, 16), nozzleMat);
    nozzle.position.set(nx, tankBottomY + 0.075, 0);
    group.add(nozzle);
  }

  // 5. Retro printed back acrylic wall ("WATER GAME" + splashes)
  const backDecalTex = createRetroBackDecalTexture();
  const backWallMat = new THREE.MeshPhysicalMaterial({
    map: backDecalTex,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(tankW, tankH), backWallMat);
  backWall.position.set(0, tankCenterY, -tankD / 2);
  backWall.renderOrder = 1;
  group.add(backWall);

  // Subtle internal blue-aqua tinted water volume glow (renders behind fish)
  const waterFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(tankW - 0.04, tankD - 0.04),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#7ce6ff'),
      roughness: 0.25,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
  );
  waterFloor.rotation.x = -Math.PI / 2;
  waterFloor.position.set(0, tankBottomY + 0.02, 0);
  waterFloor.renderOrder = 2;
  group.add(waterFloor);

  // Subtle shimmering water meniscus near the top of the tank (tiny air gap beneath the green lid)
  const meniscusMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d6f9ff'),
    roughness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const meniscus = new THREE.Mesh(
    new THREE.PlaneGeometry(tankW - 0.06, tankD - 0.06, 18, 4),
    meniscusMat
  );
  meniscus.rotation.x = Math.PI / 2;
  meniscus.position.set(0, tankTopY - 0.14, 0);
  meniscus.renderOrder = 24;
  group.add(meniscus);

  // 6. Front & Side clear acrylic tank walls (render AFTER fish & bubbles for glossy specular sheen!)
  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(tankW, tankH), acrylicMat);
  frontWall.position.set(0, tankCenterY, tankD / 2);
  frontWall.renderOrder = 26;
  group.add(frontWall);

  const sideWallGeom = new THREE.PlaneGeometry(tankD, tankH);
  const leftWall = new THREE.Mesh(sideWallGeom, acrylicEdgeMat);
  leftWall.rotation.y = -Math.PI / 2;
  leftWall.position.set(-tankW / 2, tankCenterY, 0);
  leftWall.renderOrder = 25;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeom, acrylicEdgeMat);
  rightWall.rotation.y = Math.PI / 2;
  rightWall.position.set(tankW / 2, tankCenterY, 0);
  rightWall.renderOrder = 25;
  group.add(rightWall);

  // Crisp shiny acrylic vertical corner ribs (gives unmistakable 3D transparent plastic box edges!)
  const cornerGeom = new THREE.CylinderGeometry(0.042, 0.042, tankH, 12);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const rib = new THREE.Mesh(cornerGeom, acrylicEdgeMat);
      rib.position.set(sx * (tankW / 2), tankCenterY, sz * (tankD / 2));
      rib.renderOrder = 27;
      group.add(rib);
    }
  }

  return {
    group,
    leftButton,
    rightButton,
    meniscus,
    tankBounds: {
      minX: -tankW / 2 + 0.34,
      maxX: tankW / 2 - 0.34,
      minY: tankBottomY + 0.28,
      maxY: tankTopY - 0.36,
      minZ: -tankD / 2 + 0.22,
      maxZ: tankD / 2 - 0.22,
      bottomY: tankBottomY,
      topY: tankTopY - 0.14,
    },
  };
}

/**
 * Loads models/water-fish.glb (4 vibrant tropical species from school-of-fish.zip)
 * and builds the nostalgic 90's Handheld Water Game where pressing the two yellow buttons
 * blasts bubbly water jets to keep the flubbering fish floating high in the water!
 */
export async function loadWaterGameActor(url, camera) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Could not load fish models (${res.status}): ${url}`);
  }
  const ab = await res.arrayBuffer();

  const gltfLoader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => {
    gltfLoader.parse(ab, '', resolve, reject);
  });

  // Extract the 4 species templates
  const templates = [];
  gltf.scene.traverse((obj) => {
    if (obj.isMesh) {
      templates.push(obj);
    }
  });

  if (templates.length === 0) {
    throw new Error('No fish meshes found in water-fish.glb');
  }

  const rootGroup = new THREE.Group();
  rootGroup.name = 'water-game-root';

  const toyGroup = new THREE.Group();
  rootGroup.add(toyGroup);

  const casing = buildWaterToyCasing();
  toyGroup.add(casing.group);

  const { leftButton, rightButton, meniscus, tankBounds } = casing;

  // Spawn 9 colorful tropical fish (a balanced mix of Clownfish, Blue Tang, Moorish Idol, Yellow Tang)
  const rng = createRng(1996);
  const FISH_COUNT = 9;
  const fishes = [];
  const fishGroup = new THREE.Group();
  toyGroup.add(fishGroup);

  for (let i = 0; i < FISH_COUNT; i++) {
    const tpl = templates[i % templates.length];
    const uniforms = {
      uSwimPhase: { value: rng() * Math.PI * 2 },
      uFlubber: { value: 0.35 },
      uTurnBend: { value: 0 },
    };

    const fishMat = enhanceFishMaterial(tpl.material, uniforms, `${tpl.name}-${i}`);
    const mesh = new THREE.Mesh(tpl.geometry, fishMat);
    mesh.renderOrder = 10;
    mesh.frustumCulled = false;

    const scale = 0.62 + rng() * 0.22;
    mesh.scale.setScalar(scale);

    const holder = new THREE.Group();
    holder.add(mesh);
    fishGroup.add(holder);

    // Spread fish naturally across the full width, height, and depth of the taller tank
    const fx = lerp(tankBounds.minX + 0.1, tankBounds.maxX - 0.1, (i + 0.5) / FISH_COUNT);
    const fy = lerp(tankBounds.minY + 0.25, tankBounds.maxY - 0.2, ((i * 0.6180339) % 1));
    const fz = lerp(tankBounds.minZ + 0.06, tankBounds.maxZ - 0.06, rng());
    const facingRight = i % 2 === 0;

    holder.position.set(fx, fy, fz);

    fishes.push({
      holder,
      mesh,
      uniforms,
      scale,
      radius: 0.28 * scale,
      pos: new THREE.Vector3(fx, fy, fz),
      vel: new THREE.Vector3((rng() - 0.5) * 1.1, (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.4),
      yaw: facingRight ? 0 : Math.PI,
      targetYaw: facingRight ? 0 : Math.PI,
      pitch: 0,
      roll: 0,
      rollVel: 0,
      flubberEnergy: 0.45,
      swimSpeed: 7.0 + rng() * 4.0,
      // Distinct density & jet response per fish so they spread vertically instead of rising as one clump!
      buoyancyOffset: lerp(-0.46, 0.42, (i + 0.5) / FISH_COUNT) + (rng() - 0.5) * 0.16,
      liftScale: 0.72 + rng() * 0.64,
      wanderPhase: rng() * Math.PI * 2,
      wanderFreqX: 0.55 + rng() * 0.75,
      wanderFreqY: 0.4 + rng() * 0.55,
      wanderBiasX: (i % 2 === 0 ? 1 : -1) * (0.28 + rng() * 0.35),
    });
  }

  // ========== 3D RISING AIR BUBBLES (InstancedMesh) ==========
  const MAX_BUBBLES = 96;
  const bubbleGeom = new THREE.SphereGeometry(1, 10, 8);
  const bubbleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6fbff'),
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    envMapIntensity: 1.5,
  });
  const bubbleInstanced = new THREE.InstancedMesh(bubbleGeom, bubbleMat, MAX_BUBBLES);
  bubbleInstanced.renderOrder = 18;
  bubbleInstanced.frustumCulled = false;
  toyGroup.add(bubbleInstanced);

  const bubbles = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < MAX_BUBBLES; i++) {
    bubbles.push({
      active: false,
      x: 0,
      y: tankBounds.bottomY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      r: 0.05,
      wobblePhase: rng() * Math.PI * 2,
    });
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    bubbleInstanced.setMatrixAt(i, dummy.matrix);
  }
  bubbleInstanced.instanceMatrix.needsUpdate = true;

  let bubbleCursor = 0;
  const spawnBubbleBurst = (nozzleX, count, strength = 1.0) => {
    for (let k = 0; k < count; k++) {
      const b = bubbles[bubbleCursor];
      bubbleCursor = (bubbleCursor + 1) % MAX_BUBBLES;
      b.active = true;
      b.x = nozzleX + (rng() - 0.5) * 0.24;
      b.y = tankBounds.bottomY + 0.14 + rng() * 0.14;
      b.z = (rng() - 0.5) * 0.36;
      // Angle jet slightly inward from each side nozzle so it swirls the whole tank!
      const inward = nozzleX < 0 ? 1 : -1;
      b.vx = inward * (0.45 + rng() * 0.9) * strength + (rng() - 0.5) * 0.7;
      b.vy = (3.4 + rng() * 2.6) * strength;
      b.vz = (rng() - 0.5) * 0.75;
      b.r = 0.032 + rng() * 0.058;
      b.wobblePhase = rng() * Math.PI * 2;
    }
  };

  // Water jet impulse applied to all fish in the pressurized nozzle current!
  let leftJetPower = 0;
  let rightJetPower = 0;
  let toyKickY = 0;
  let toyKickVelY = 0;
  let meniscusRipple = 0;
  let holdPulseTimer = 0;

  const fireWaterJet = (side, burstMultiplier = 1.0) => {
    const isLeft = side === 'left';
    const nozzleX = isLeft ? -1.18 : 1.18;
    const inward = isLeft ? 1 : -1;

    if (isLeft) leftJetPower = Math.max(leftJetPower, 1.0);
    else rightJetPower = Math.max(rightJetPower, 1.0);

    spawnBubbleBurst(nozzleX, Math.round(13 * burstMultiplier), 1.05 + 0.25 * burstMultiplier);
    toyKickVelY -= 0.40 * burstMultiplier;
    meniscusRipple = Math.min(1.0, meniscusRipple + 0.45 * burstMultiplier);

    // Push nearby fish upward with a lively fanning plume & turbulent swirl so the school scatters across the whole tank!
    for (const f of fishes) {
      const dx = f.pos.x - nozzleX;
      const dy = Math.max(0, f.pos.y - tankBounds.bottomY);
      const horizFalloff = Math.exp(-(dx * dx) / (2 * 1.45 * 1.45));
      const vertFalloff = 1.0 / (1.0 + dy * 0.28);
      const impact = (0.16 + 1.05 * horizFalloff) * vertFalloff * burstMultiplier * f.liftScale;

      // Fan fish outward from the jet center (left of nozzle -> pushed left, right of nozzle -> pushed right)
      // plus gentle top vortex circulation and per-fish chaotic swirl so they don't clump in the middle!
      const fanDir = Math.abs(dx) > 0.12 ? Math.sign(dx) : rng() < 0.5 ? -1 : 1;
      const topSpread = clamp((f.pos.y - tankBounds.bottomY) / 3.8, 0, 1);
      const swirlX =
        fanDir * (0.95 + rng() * 1.35) +
        inward * (0.55 - topSpread * 0.95) +
        (rng() - 0.5) * 1.6;

      f.vel.y += (3.6 + rng() * 2.1) * impact;
      f.vel.x += swirlX * impact;
      f.vel.z += (rng() - 0.5) * 1.9 * impact;

      f.flubberEnergy = Math.min(1.6, f.flubberEnergy + 1.05 * impact);
      f.rollVel += (rng() - 0.5) * 6.0 * impact;
    }
  };

  // Keyboard support: A / ArrowLeft = left yellow button, D / ArrowRight = right yellow button, Space = both!
  const keysHeld = new Set();
  let isActiveOnScreen = false;

  const onKeyDown = (e) => {
    if (!isActiveOnScreen) return;
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') {
      if (!keysHeld.has('left')) {
        keysHeld.add('left');
        leftButton.pressed = true;
        fireWaterJet('left', 1.15);
      }
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      if (!keysHeld.has('right')) {
        keysHeld.add('right');
        rightButton.pressed = true;
        fireWaterJet('right', 1.15);
      }
    } else if (code === 'Space') {
      e.preventDefault();
      if (!keysHeld.has('both')) {
        keysHeld.add('both');
        leftButton.pressed = true;
        rightButton.pressed = true;
        fireWaterJet('left', 1.0);
        fireWaterJet('right', 1.0);
      }
    }
  };

  const onKeyUp = (e) => {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') {
      keysHeld.delete('left');
      leftButton.pressed = keysHeld.has('both');
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      keysHeld.delete('right');
      rightButton.pressed = keysHeld.has('both');
    } else if (code === 'Space') {
      keysHeld.delete('both');
      leftButton.pressed = keysHeld.has('left');
      rightButton.pressed = keysHeld.has('right');
    }
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Subtle 3D inspection parallax tilt as cursor moves over screen
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camForward = new THREE.Vector3();
  const lastWorldCenter = new THREE.Vector3();
  const targetTilt = new THREE.Vector2(0, 0);
  const currentTilt = new THREE.Vector2(0, 0);
  const raycaster = new THREE.Raycaster();
  const meniscusBaseY = meniscus.geometry.attributes.position.array.slice();
  let simTime = 0;

  const updatePlacement = () => {
    camera.updateMatrixWorld(true);
    camera.matrixWorld.extractBasis(camRight, camUp, camForward);

    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const baseScale = aspect < 0.78 ? 1.18 * (aspect / 0.78) : 1.18;
    const scale = clamp(baseScale, 0.58, 1.24);

    toyGroup.position.copy(lastWorldCenter);
    toyGroup.scale.setScalar(scale);
  };

  return {
    group: rootGroup,

    setResponsiveScale() {
      updatePlacement();
    },

    placeAtWorldCenter(worldCenter) {
      isActiveOnScreen = true;
      lastWorldCenter.copy(worldCenter);
      updatePlacement();
      leftButton.pressed = false;
      rightButton.pressed = false;
      keysHeld.clear();
      targetTilt.set(0, 0);
      currentTilt.set(0, 0);
    },

    onDeactivate() {
      isActiveOnScreen = false;
      leftButton.pressed = false;
      rightButton.pressed = false;
      keysHeld.clear();
    },

    giveEntranceImpulse() {
      // Nostalgic little welcome squirt from both nozzles when you open the Water Game!
      fireWaterJet('left', 0.8);
      fireWaterJet('right', 0.8);
    },

    setTargetWorld(worldPos) {
      // Subtle 3D parallax tilt following cursor cleanly without obstructing button clicks
      const rel = worldPos.clone().sub(lastWorldCenter);
      targetTilt.set(
        clamp(rel.x * 0.032, -0.16, 0.16),
        clamp(-rel.y * 0.025, -0.12, 0.12)
      );
    },

    /**
     * Raycasts directly onto the 3D Left & Right yellow buttons (or left/right halves of the toy!)
     */
    handlePointerDownNdc(ndcVec) {
      toyGroup.updateMatrixWorld(true);
      raycaster.setFromCamera(ndcVec, camera);
      const hits = raycaster.intersectObjects([leftButton.hitMesh, rightButton.hitMesh], false);

      if (hits.length > 0) {
        const hitName = hits[0].object.name;
        if (hitName === 'water-btn-left') {
          leftButton.pressed = true;
          fireWaterJet('left', 1.2);
          return true;
        }
        if (hitName === 'water-btn-right') {
          rightButton.pressed = true;
          fireWaterJet('right', 1.2);
          return true;
        }
      }

      // Friendly fallback: clicking anywhere on the left or right side of the canvas pumps that jet!
      if (ndcVec.x < 0) {
        leftButton.pressed = true;
        fireWaterJet('left', 1.15);
      } else {
        rightButton.pressed = true;
        fireWaterJet('right', 1.15);
      }
      return true;
    },

    handlePointerUp() {
      leftButton.pressed = keysHeld.has('left') || keysHeld.has('both');
      rightButton.pressed = keysHeld.has('right') || keysHeld.has('both');
    },

    update(dt) {
      const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);
      simTime += clampedDt;

      // 1. Holding a yellow button emits pulsed continuous bubble bursts!
      if (leftButton.pressed || rightButton.pressed) {
        holdPulseTimer += clampedDt;
        if (holdPulseTimer >= 0.16) {
          holdPulseTimer = 0;
          if (leftButton.pressed) fireWaterJet('left', 0.62);
          if (rightButton.pressed) fireWaterJet('right', 0.62);
        }
      } else {
        holdPulseTimer = 0;
      }

      // 2. Animate physical 3D yellow button depression & subtle casing recoil
      const btnSpeed = Math.min(26 * clampedDt, 1);
      leftButton.depress += ((leftButton.pressed ? 1 : 0) - leftButton.depress) * btnSpeed;
      rightButton.depress += ((rightButton.pressed ? 1 : 0) - rightButton.depress) * btnSpeed;
      leftButton.group.position.z = leftButton.restZ - leftButton.depress * 0.18;
      rightButton.group.position.z = rightButton.restZ - rightButton.depress * 0.18;

      // Spring recoil on the handheld toy casing
      toyKickVelY += (-140 * toyKickY - 16 * toyKickVelY) * clampedDt;
      toyKickY += toyKickVelY * clampedDt;

      // Smooth 3D inspection parallax orientation
      currentTilt.lerp(targetTilt, Math.min(6 * clampedDt, 1));
      camera.matrixWorld.extractBasis(camRight, camUp, camForward);
      const basisMat = new THREE.Matrix4().makeBasis(camRight, camUp, camForward);
      toyGroup.quaternion.setFromRotationMatrix(basisMat);
      toyGroup.rotateY(currentTilt.x);
      toyGroup.rotateX(currentTilt.y + 0.08);
      toyGroup.position.copy(lastWorldCenter).addScaledVector(camUp, toyKickY);

      // 3. Animate shimmering water meniscus ripples at top of tank
      meniscusRipple *= Math.exp(-clampedDt * 2.2);
      const mPos = meniscus.geometry.attributes.position;
      for (let i = 0; i < mPos.count; i++) {
        const bx = meniscusBaseY[i * 3];
        const by = meniscusBaseY[i * 3 + 1];
        const wave =
          Math.sin(bx * 3.8 + simTime * 6.5) * (0.012 + meniscusRipple * 0.045) +
          Math.cos(by * 5.0 - simTime * 5.0) * (0.006 + meniscusRipple * 0.02);
        mPos.setZ(i, wave);
      }
      mPos.needsUpdate = true;

      // 4. Update rising 3D air bubbles
      leftJetPower *= Math.exp(-clampedDt * 4.5);
      rightJetPower *= Math.exp(-clampedDt * 4.5);

      for (let i = 0; i < MAX_BUBBLES; i++) {
        const b = bubbles[i];
        if (!b.active) continue;

        b.vy += 2.8 * clampedDt; // buoyant upward acceleration
        b.vx *= Math.exp(-clampedDt * 2.2);
        b.vz *= Math.exp(-clampedDt * 2.2);

        b.x += (b.vx + Math.sin(simTime * 11 + b.wobblePhase) * 0.32) * clampedDt;
        b.y += b.vy * clampedDt;
        b.z += b.vz * clampedDt;

        // Clamp horizontally inside acrylic walls
        b.x = clamp(b.x, tankBounds.minX - 0.22, tankBounds.maxX + 0.22);
        b.z = clamp(b.z, tankBounds.minZ - 0.14, tankBounds.maxZ + 0.14);

        if (b.y >= tankBounds.topY - 0.04) {
          b.active = false;
          dummy.scale.setScalar(0.0001);
        } else {
          dummy.position.set(b.x, b.y, b.z);
          // Slight flattened oblate real underwater air-bubble shape!
          dummy.scale.set(b.r * 1.08, b.r * 0.88, b.r * 1.08);
        }
        dummy.updateMatrix();
        bubbleInstanced.setMatrixAt(i, dummy.matrix);
      }
      bubbleInstanced.instanceMatrix.needsUpdate = true;

      // 5. Update 9 flubbering 3D tropical fish inside the clear water tank!
      const waterDrag = Math.exp(-clampedDt * 1.85);

      for (let i = 0; i < FISH_COUNT; i++) {
        const f = fishes[i];

        // Gentle underwater sinking gravity (varied per fish so they layer vertically!)
        const gravity = -1.62 + f.buoyancyOffset;
        f.vel.y += gravity * clampedDt;

        // Independent lazy swimming wander in all directions so fish drift apart organically
        if (f.pos.y > tankBounds.minY + 0.08) {
          const wx =
            Math.sin(simTime * f.wanderFreqX + f.wanderPhase) * 0.85 +
            Math.cos(simTime * 0.33 + i * 2.1) * f.wanderBiasX;
          const wy = Math.sin(simTime * f.wanderFreqY + f.wanderPhase * 1.3) * 0.35;
          const wz = Math.cos(simTime * 0.7 + i * 1.9) * 0.22;
          f.vel.x += wx * clampedDt;
          f.vel.y += wy * clampedDt;
          f.vel.z += wz * clampedDt;
        }

        // Viscous underwater drag
        f.vel.multiplyScalar(waterDrag);

        const spd = f.vel.length();
        if (spd > 6.5) f.vel.multiplyScalar(6.5 / spd);

        f.pos.addScaledVector(f.vel, clampedDt);

        // Soft acrylic tank wall, floor & water-surface bounce
        if (f.pos.x < tankBounds.minX) {
          f.pos.x = tankBounds.minX;
          f.vel.x = Math.abs(f.vel.x) * 0.52 + 0.25;
        } else if (f.pos.x > tankBounds.maxX) {
          f.pos.x = tankBounds.maxX;
          f.vel.x = -Math.abs(f.vel.x) * 0.52 - 0.25;
        }

        if (f.pos.y < tankBounds.minY) {
          f.pos.y = tankBounds.minY;
          f.vel.y = Math.abs(f.vel.y) * 0.24;
          f.vel.x *= 0.88;
        } else if (f.pos.y > tankBounds.maxY) {
          f.pos.y = tankBounds.maxY;
          f.vel.y = -Math.abs(f.vel.y) * 0.42;
          // Fan sideways along the top surface instead of bunching at the top center!
          f.vel.x += (f.pos.x >= 0 ? 1 : -1) * 0.35;
          meniscusRipple = Math.min(1.0, meniscusRipple + 0.15);
        }

        if (f.pos.z < tankBounds.minZ) {
          f.pos.z = tankBounds.minZ;
          f.vel.z = Math.abs(f.vel.z) * 0.45;
        } else if (f.pos.z > tankBounds.maxZ) {
          f.pos.z = tankBounds.maxZ;
          f.vel.z = -Math.abs(f.vel.z) * 0.45;
        }
      }

      // Generous personal-space separation + soft collisions so the 9 fish spread out instead of clumping!
      for (let i = 0; i < FISH_COUNT; i++) {
        for (let j = i + 1; j < FISH_COUNT; j++) {
          const a = fishes[i];
          const b = fishes[j];
          const dx = b.pos.x - a.pos.x;
          const dy = b.pos.y - a.pos.y;
          const dz = b.pos.z - a.pos.z;
          const d2 = dx * dx + dy * dy + dz * dz;

          // Wide gentle personal-space steering field keeps the school gracefully spaced out
          const comfortD = (a.radius + b.radius) * 2.9;
          if (d2 < comfortD * comfortD && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const nx = dx / d;
            const ny = dy / d;
            const nz = dz / d;

            const softRepel = ((comfortD - d) / comfortD) * 2.4 * clampedDt;
            a.vel.x -= nx * softRepel;
            a.vel.y -= ny * softRepel * 0.85;
            a.vel.z -= nz * softRepel * 0.6;
            b.vel.x += nx * softRepel;
            b.vel.y += ny * softRepel * 0.85;
            b.vel.z += nz * softRepel * 0.6;

            // Direct physical body separation
            const hardD = (a.radius + b.radius) * 1.65;
            if (d < hardD) {
              const push = (hardD - d) * 0.48;
              a.pos.x -= nx * push;
              a.pos.y -= ny * push;
              a.pos.z -= nz * push;
              b.pos.x += nx * push;
              b.pos.y += ny * push;
              b.pos.z += nz * push;
              a.vel.x -= nx * push * 2.2;
              a.vel.y -= ny * push * 2.2;
              b.vel.x += nx * push * 2.2;
              b.vel.y += ny * push * 2.2;
            }
          }
        }
      }

      // Apply smooth fish orientations & vertex-shader flubbering tail animations!
      for (let i = 0; i < FISH_COUNT; i++) {
        const f = fishes[i];
        f.holder.position.copy(f.pos);

        // Smoothly flip facing left/right when moving noticeably horizontally
        if (f.vel.x > 0.35) f.targetYaw = 0;
        else if (f.vel.x < -0.35) f.targetYaw = Math.PI;
        f.yaw += (f.targetYaw - f.yaw) * Math.min(6.5 * clampedDt, 1);

        // Pitch fish nose softly upward when rocketing up in bubbles, gently level when sinking
        const facingSign = Math.cos(f.yaw) >= 0 ? 1 : -1;
        const targetPitch = clamp(f.vel.y * 0.22 * facingSign, -0.78, 0.78);
        f.pitch += (targetPitch - f.pitch) * Math.min(7.5 * clampedDt, 1);

        // Gentle spring-damped playful roll wobble from water turbulence
        f.rollVel += (-24 * f.roll - 5.5 * f.rollVel) * clampedDt;
        f.roll = clamp(f.roll + f.rollVel * clampedDt, -0.65, 0.65);

        f.holder.rotation.set(f.roll, f.yaw, f.pitch);

        // Drive flubbering tail wave! Faster & bigger when blasted by water jets, calmer near bottom
        const moveEnergy = clamp(f.vel.length() * 0.38, 0.12, 1.35);
        f.flubberEnergy = Math.max(moveEnergy, f.flubberEnergy * Math.exp(-clampedDt * 1.6));
        f.uniforms.uSwimPhase.value += clampedDt * (f.swimSpeed + f.flubberEnergy * 11.0);
        f.uniforms.uFlubber.value = 0.22 + f.flubberEnergy * 0.85;
        f.uniforms.uTurnBend.value = clamp(f.vel.x * 0.24, -0.9, 0.9);
      }
    },

    getSplashAnchor(outVec) {
      toyGroup.updateMatrixWorld(true);
      outVec.set(0, tankBounds.topY, 0).applyMatrix4(toyGroup.matrixWorld);
      return outVec;
    },
  };
}
