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
  grad.addColorStop(0, 'rgba(190, 245, 255, 0.22)');
  grad.addColorStop(0.55, 'rgba(140, 228, 255, 0.16)');
  grad.addColorStop(1, 'rgba(90, 200, 240, 0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Retro "WATER GAME" title printed across upper back acrylic wall
  ctx.save();
  ctx.font = '700 84px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.fillText('WATER GAME', w * 0.5, h * 0.14);
  ctx.restore();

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

  // Tank interior coordinates (centered around y = +0.55)
  const tankW = 3.56;
  const tankH = 3.24;
  const tankD = 1.16;
  const tankCenterY = 0.62;
  const tankBottomY = tankCenterY - tankH / 2; // -1.00
  const tankTopY = tankCenterY + tankH / 2;    // +2.24

  // 1. Chunky trapezoidal neon-green base (y = -2.38 .. -0.96)
  const baseShape = new THREE.Shape();
  const bwTop = 2.02;
  const bwBot = 2.24;
  const bh = 1.44;
  const r = 0.22;
  baseShape.moveTo(-bwBot + r, 0);
  baseShape.lineTo(bwBot - r, 0);
  baseShape.quadraticCurveTo(bwBot, 0, bwBot - 0.03, r);
  baseShape.lineTo(bwTop + 0.03, bh - r);
  baseShape.quadraticCurveTo(bwTop, bh, bwTop - r, bh);
  baseShape.lineTo(-bwTop + r, bh);
  baseShape.quadraticCurveTo(-bwTop, bh, -bwTop - 0.03, bh - r);
  baseShape.lineTo(-bwBot + 0.03, r);
  baseShape.quadraticCurveTo(-bwBot, 0, -bwBot + r, 0);

  const baseDepth = 1.34;
  const baseGeom = new THREE.ExtrudeGeometry(baseShape, {
    depth: baseDepth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.11,
    bevelSegments: 5,
    curveSegments: 16,
  });
  baseGeom.translate(0, tankBottomY - bh + 0.02, -baseDepth / 2);
  const baseMesh = new THREE.Mesh(baseGeom, greenPlasticMat);
  group.add(baseMesh);

  // Inner raised lip cradle around the bottom of the acrylic tank
  const cradleMesh = new THREE.Mesh(
    new THREE.BoxGeometry(tankW + 0.26, 0.24, tankD + 0.26),
    greenPlasticMat
  );
  cradleMesh.position.set(0, tankBottomY - 0.04, 0);
  group.add(cradleMesh);

  // 2. Rounded bright neon-green top cap/lid (sits cleanly on top of the acrylic tank)
  const lidShape = new THREE.Shape();
  const lw = 2.02;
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
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 5,
    curveSegments: 20,
  });
  lidGeom.rotateX(Math.PI / 2);
  const lidMesh = new THREE.Mesh(lidGeom, greenPlasticMat);
  lidMesh.position.set(0, tankTopY + 0.24, 0);
  group.add(lidMesh);

  // Cute white rubber water-filler stopper plug on top-right of lid (just like reference photo!)
  const stopper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 24), whitePlugMat);
  stopper.position.set(1.18, tankTopY + 0.32, 0.04);
  group.add(stopper);

  // 3. Twin molded button collars & chunky sunny-yellow push buttons (Left & Right)
  const btnY = tankBottomY - 0.76;
  const btnFrontZ = baseDepth / 2 + 0.14;
  const btnX = 1.08;

  const makeButtonUnit = (sideX, name) => {
    // Raised arched green collar bezel around each yellow button
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.52, 0.24, 24),
      greenPlasticMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(sideX, btnY, btnFrontZ - 0.02);
    group.add(collar);

    // Movable yellow plunger button
    const btnGroup = new THREE.Group();
    btnGroup.position.set(sideX, btnY, btnFrontZ + 0.18);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.31, 0.33, 0.44, 28),
      yellowBtnMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.name = name;
    btnGroup.add(barrel);

    // Rounded domed button cap face
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      yellowBtnMat
    );
    cap.rotation.x = Math.PI / 2;
    cap.scale.set(1, 0.32, 1);
    cap.position.z = 0.21;
    cap.name = name;
    btnGroup.add(cap);

    // Generous invisible touch/click hit target over each button & its base side
    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 1.5, 1.1),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitBox.position.set(0, 0, 0.05);
    hitBox.name = name;
    btnGroup.add(hitBox);

    group.add(btnGroup);
    return {
      group: btnGroup,
      hitMesh: hitBox,
      restZ: btnFrontZ + 0.18,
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
  for (const nx of [-1.05, 1.05]) {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 0.16, 16), nozzleMat);
    nozzle.position.set(nx, tankBottomY + 0.08, 0);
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

    // Start fish nicely spread out in mid-upper water so they gently drift down right as it opens!
    const fx = lerp(tankBounds.minX + 0.15, tankBounds.maxX - 0.15, (i + 0.5) / FISH_COUNT);
    const fy = lerp(tankBounds.minY + 0.5, tankBounds.maxY - 0.25, rng());
    const fz = lerp(tankBounds.minZ + 0.08, tankBounds.maxZ - 0.08, rng());
    const facingRight = i % 2 === 0;

    holder.position.set(fx, fy, fz);

    fishes.push({
      holder,
      mesh,
      uniforms,
      scale,
      radius: 0.26 * scale,
      pos: new THREE.Vector3(fx, fy, fz),
      vel: new THREE.Vector3((rng() - 0.5) * 0.4, 0.3 + rng() * 0.4, (rng() - 0.5) * 0.2),
      yaw: facingRight ? 0 : Math.PI,
      targetYaw: facingRight ? 0 : Math.PI,
      pitch: 0,
      roll: 0,
      rollVel: 0,
      flubberEnergy: 0.45,
      swimSpeed: 7.5 + rng() * 3.5,
      buoyancyOffset: (rng() - 0.5) * 0.26, // slight natural density difference per fish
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
    const nozzleX = isLeft ? -1.05 : 1.05;
    const inward = isLeft ? 1 : -1;

    if (isLeft) leftJetPower = Math.max(leftJetPower, 1.0);
    else rightJetPower = Math.max(rightJetPower, 1.0);

    spawnBubbleBurst(nozzleX, Math.round(12 * burstMultiplier), 0.95 + 0.25 * burstMultiplier);
    toyKickVelY -= 0.42 * burstMultiplier;
    meniscusRipple = Math.min(1.0, meniscusRipple + 0.45 * burstMultiplier);

    // Push nearby fish strongly upward & swirling inward, exciting their flubbering tails!
    for (const f of fishes) {
      const dx = f.pos.x - nozzleX;
      const dy = Math.max(0, f.pos.y - tankBounds.bottomY);
      const horizFalloff = Math.exp(-(dx * dx) / (2 * 1.45 * 1.45));
      const vertFalloff = 1.0 / (1.0 + dy * 0.32);
      const impact = (0.28 + 0.92 * horizFalloff) * vertFalloff * burstMultiplier;

      // Strong upward jet lift + playful swirling cross-current + slight random turbulence
      f.vel.y += (3.8 + rng() * 1.4) * impact;
      f.vel.x += (inward * (1.2 + rng() * 0.8) + (dx * 0.35)) * impact;
      f.vel.z += (rng() - 0.5) * 1.4 * impact;

      // Excite fish flubbering & tumbling!
      f.flubberEnergy = Math.min(1.6, f.flubberEnergy + 1.05 * impact);
      f.rollVel += (rng() - 0.5) * 5.5 * impact;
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
    const baseScale = aspect < 0.78 ? 1.24 * (aspect / 0.78) : 1.24;
    const scale = clamp(baseScale, 0.62, 1.32);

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

        // Gentle underwater sinking gravity (keeps them slowly descending unless you pump the buttons!)
        const gravity = -1.68 + f.buoyancyOffset;
        f.vel.y += gravity * clampedDt;

        // Subtle lazy underwater side drift while aloft
        if (f.pos.y > tankBounds.minY + 0.12) {
          f.vel.x += Math.sin(simTime * 1.8 + i * 1.7) * 0.22 * clampedDt;
        }

        // Viscous underwater drag
        f.vel.multiplyScalar(waterDrag);

        // Clamp speed so fish stay fluid and playful
        const spd = f.vel.length();
        if (spd > 6.5) f.vel.multiplyScalar(6.5 / spd);

        f.pos.addScaledVector(f.vel, clampedDt);

        // Soft acrylic tank wall, floor & water-surface bounce
        if (f.pos.x < tankBounds.minX) {
          f.pos.x = tankBounds.minX;
          f.vel.x = Math.abs(f.vel.x) * 0.45 + 0.15;
        } else if (f.pos.x > tankBounds.maxX) {
          f.pos.x = tankBounds.maxX;
          f.vel.x = -Math.abs(f.vel.x) * 0.45 - 0.15;
        }

        if (f.pos.y < tankBounds.minY) {
          f.pos.y = tankBounds.minY;
          f.vel.y = Math.abs(f.vel.y) * 0.22;
          f.vel.x *= 0.85;
        } else if (f.pos.y > tankBounds.maxY) {
          f.pos.y = tankBounds.maxY;
          f.vel.y = -Math.abs(f.vel.y) * 0.35;
          meniscusRipple = Math.min(1.0, meniscusRipple + 0.15);
        }

        if (f.pos.z < tankBounds.minZ) {
          f.pos.z = tankBounds.minZ;
          f.vel.z = Math.abs(f.vel.z) * 0.4;
        } else if (f.pos.z > tankBounds.maxZ) {
          f.pos.z = tankBounds.maxZ;
          f.vel.z = -Math.abs(f.vel.z) * 0.4;
        }
      }

      // Soft fish-to-fish underwater collisions so the 9 fish bump & tumble past each other cleanly
      for (let i = 0; i < FISH_COUNT; i++) {
        for (let j = i + 1; j < FISH_COUNT; j++) {
          const a = fishes[i];
          const b = fishes[j];
          const dx = b.pos.x - a.pos.x;
          const dy = b.pos.y - a.pos.y;
          const dz = b.pos.z - a.pos.z;
          const minD = (a.radius + b.radius) * 1.45;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < minD * minD && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const push = (minD - d) * 0.45;
            const nx = dx / d;
            const ny = dy / d;
            const nz = dz / d;
            a.pos.x -= nx * push;
            a.pos.y -= ny * push;
            a.pos.z -= nz * push;
            b.pos.x += nx * push;
            b.pos.y += ny * push;
            b.pos.z += nz * push;
            a.vel.x -= nx * push * 1.8;
            a.vel.y -= ny * push * 1.8;
            b.vel.x += nx * push * 1.8;
            b.vel.y += ny * push * 1.8;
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
