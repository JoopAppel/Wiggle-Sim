import * as THREE from 'three';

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

function createRng(seed = 4217) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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
 * Generates realistic segmented wet earthworm PBR maps (albedo, roughness, bump):
 * rich damp rose-brown earthworm segments, distinct pale-tan clitellum saddle,
 * subtle dorsal shading, and glossy mucous roughness variation.
 */
function createWormTextures() {
  const width = 256;
  const height = 512;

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

    // Pale fleshy clitellum saddle band around v = 0.23..0.33
    const clitellum =
      smoothstep(0.215, 0.25, v) * (1 - smoothstep(0.315, 0.35, v));

    // Crisp annulated body segments (~74 rings along body, smooth across clitellum)
    const ringWave = Math.sin(v * Math.PI * 2 * 74);
    const ringRidge = (0.5 + 0.5 * ringWave) * (1 - clitellum * 0.78);

    // Deeper reddish-purple head end, slightly paler tapered tail end
    const headTint = 1 - smoothstep(0.0, 0.24, v);
    const tailTint = smoothstep(0.72, 1.0, v);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const theta = u * Math.PI * 2;
      const nx = Math.cos(theta);
      const ny = Math.sin(theta);

      const mottle = smoothNoise(nx * 2.5 + 3.1, ny * 2.5 + v * 14.0);
      const dorsal = 0.5 + 0.5 * Math.sin(theta);

      // Rich organic fleshy base (multiplied by per-worm vertex colors)
      let r = 212 - headTint * 28 + tailTint * 16 + (mottle - 0.5) * 14;
      let g = 148 - headTint * 36 + tailTint * 22 - dorsal * 18 + (mottle - 0.5) * 12;
      let b = 142 - headTint * 30 + tailTint * 18 - dorsal * 14 + (mottle - 0.5) * 12;

      // Crisp ring groove shading
      const grooveShade = 0.80 + 0.20 * ringRidge;
      r *= grooveShade;
      g *= grooveShade;
      b *= grooveShade;

      // Distinct paler fleshy-beige clitellum band
      if (clitellum > 0.001) {
        r = lerp(r, 238, clitellum * 0.62);
        g = lerp(g, 196, clitellum * 0.68);
        b = lerp(b, 174, clitellum * 0.65);
      }

      // Wet slimy sheen (glossy ~0.26 on ridges, ~0.42 in creases — avoids plastic whiteout!)
      let rough = 0.28 + (1 - ringRidge) * 0.16 + (mottle - 0.5) * 0.06;
      rough = lerp(rough, 0.25, clitellum * 0.55);
      rough = clamp(rough, 0.18, 0.60);

      // Segmented ring bump map
      let bump = 0.5 + (ringRidge - 0.5) * 0.78 + (mottle - 0.5) * 0.08;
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
  albedoMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.flipY = false;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.flipY = false;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  return { albedoMap, roughnessMap, bumpMap };
}

/**
 * Generates dark damp potting-soil / humus bed texture for the tray bottom.
 */
function createSoilTextures() {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');
  const aImg = aCtx.createImageData(size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = smoothNoise(u * 10 + 1.3, v * 10 + 5.7);
      const n2 = smoothNoise(u * 34 + 7.1, v * 34 + 2.4);
      const n3 = smoothNoise(u * 96 + 13.5, v * 96 + 9.2);
      const grain = n1 * 0.42 + n2 * 0.36 + n3 * 0.22;

      const dx = (u - 0.5) * 2;
      const dy = (v - 0.5) * 2;
      const edgeAO = 1 - smoothstep(0.55, 1.15, Math.hypot(dx, dy)) * 0.45;

      const idx = (y * size + x) * 4;
      aImg.data[idx] = clamp(Math.round((28 + grain * 26) * edgeAO), 0, 255);
      aImg.data[idx + 1] = clamp(Math.round((19 + grain * 18) * edgeAO), 0, 255);
      aImg.data[idx + 2] = clamp(Math.round((13 + grain * 12) * edgeAO), 0, 255);
      aImg.data[idx + 3] = 255;

      const bVal = clamp(Math.round(grain * 255), 0, 255);
      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { map, bumpMap };
}

/**
 * Builds the smooth matte dark-ceramic 3D specimen tray with high-segment rounded corners.
 */
function createTrayMesh(innerW, innerH, wallHeight, wallThick, cornerR) {
  const group = new THREE.Group();

  const makeRoundedRectShape = (w, h, r) => {
    const hw = w / 2;
    const hh = h / 2;
    const cr = Math.min(r, hw * 0.45, hh * 0.45);
    const shape = new THREE.Shape();
    shape.moveTo(-hw + cr, -hh);
    shape.lineTo(hw - cr, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    shape.lineTo(hw, hh - cr);
    shape.quadraticCurveTo(hw, hh, hw - cr, hh);
    shape.lineTo(-hw + cr, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    shape.lineTo(-hw, -hh + cr);
    shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
    return shape;
  };

  const outerShape = makeRoundedRectShape(
    innerW + wallThick * 2,
    innerH + wallThick * 2,
    cornerR + wallThick
  );
  const innerHole = makeRoundedRectShape(innerW, innerH, cornerR);
  outerShape.holes.push(innerHole);

  const wallGeom = new THREE.ExtrudeGeometry(outerShape, {
    depth: wallHeight,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 8,
    curveSegments: 36,
  });

  // Smooth matte dark slate-ceramic material (keeps specular spotlight on the wet worms!)
  const trayMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#202621'),
    roughness: 0.68,
    metalness: 0.06,
    clearcoat: 0.14,
    clearcoatRoughness: 0.55,
    envMapIntensity: 0.42,
  });

  const walls = new THREE.Mesh(wallGeom, trayMat);
  walls.position.z = -0.04;
  group.add(walls);

  const basePlate = new THREE.Mesh(
    new THREE.ShapeGeometry(
      makeRoundedRectShape(
        innerW + wallThick * 1.4,
        innerH + wallThick * 1.4,
        cornerR + wallThick * 0.6
      ),
      32
    ),
    trayMat
  );
  basePlate.position.z = -0.08;
  group.add(basePlate);

  const { map: soilMap, bumpMap: soilBump } = createSoilTextures();
  const soilShape = makeRoundedRectShape(innerW + 0.08, innerH + 0.08, cornerR);
  const soilGeom = new THREE.ShapeGeometry(soilShape, 32);
  const posA = soilGeom.attributes.position;
  const uvA = soilGeom.attributes.uv;
  for (let i = 0; i < posA.count; i++) {
    uvA.setXY(
      i,
      (posA.getX(i) + innerW * 0.5) / innerW,
      (posA.getY(i) + innerH * 0.5) / innerH
    );
  }
  uvA.needsUpdate = true;

  const soilMat = new THREE.MeshStandardMaterial({
    map: soilMap,
    bumpMap: soilBump,
    bumpScale: 0.055,
    roughness: 0.84,
    metalness: 0.02,
    envMapIntensity: 0.35,
  });

  const soilMesh = new THREE.Mesh(soilGeom, soilMat);
  soilMesh.position.z = 0.0;
  group.add(soilMesh);

  return group;
}

/**
 * Evaluates a Centripetal/Uniform Catmull-Rom point from 4 control nodes in flat Float32Array `p`.
 */
function sampleCatmullRom(p, nodeCount, uNorm, out) {
  const maxSeg = nodeCount - 1;
  const scaled = clamp(uNorm, 0, 1) * maxSeg;
  const i1 = Math.min(Math.floor(scaled), maxSeg - 1);
  const t = scaled - i1;
  const i0 = Math.max(0, i1 - 1);
  const i2 = Math.min(maxSeg, i1 + 1);
  const i3 = Math.min(maxSeg, i1 + 2);

  const t2 = t * t;
  const t3 = t2 * t;

  const p0x = p[i0 * 3], p0y = p[i0 * 3 + 1], p0z = p[i0 * 3 + 2];
  const p1x = p[i1 * 3], p1y = p[i1 * 3 + 1], p1z = p[i1 * 3 + 2];
  const p2x = p[i2 * 3], p2y = p[i2 * 3 + 1], p2z = p[i2 * 3 + 2];
  const p3x = p[i3 * 3], p3y = p[i3 * 3 + 1], p3z = p[i3 * 3 + 2];

  out.x =
    0.5 *
    (2 * p1x +
      (-p0x + p2x) * t +
      (2 * p0x - 5 * p1x + 4 * p2x - p3x) * t2 +
      (-p0x + 3 * p1x - 3 * p2x + p3x) * t3);
  out.y =
    0.5 *
    (2 * p1y +
      (-p0y + p2y) * t +
      (2 * p0y - 5 * p1y + 4 * p2y - p3y) * t2 +
      (-p0y + 3 * p1y - 3 * p2y + p3y) * t3);
  out.z =
    0.5 *
    (2 * p1z +
      (-p0z + p2z) * t +
      (2 * p0z - 5 * p1z + 4 * p2z - p3z) * t2 +
      (-p0z + 3 * p1z - 3 * p2z + p3z) * t3);
}

/**
 * Creates the top-down 3D tray filled with 48 ultra-smooth Catmull-Rom glossy earthworms.
 * - At rest: 100% still, piled organically on top of each other across 4 layers.
 * - On cursor motion through the tray: worms smoothly part aside, bump neighbors, and flubber
 *   in silky curved S-waves without angular kinks before settling back down!
 */
export function createWormBinActor(camera) {
  const INNER_W = 5.4;
  const INNER_H = 4.25;
  const HALF_W = INNER_W / 2;
  const HALF_H = INNER_H / 2;
  const WALL_HEIGHT = 0.88;
  const WALL_THICK = 0.24;
  const CORNER_R = 0.55;

  const WORM_COUNT = 48;
  const PHYSICS_NODES = 22; // Higher segment density -> supple, soft, non-stiff earthworm curves!
  const RENDER_RINGS = 48;  // Silky Catmull-Rom interpolated rings per worm (zero zig-zags!)
  const RADIAL_SEGS = 14;
  const RING_STRIDE = RADIAL_SEGS + 1;

  const rootGroup = new THREE.Group();
  rootGroup.name = 'worm-bin-root';

  const binGroup = new THREE.Group();
  rootGroup.add(binGroup);

  const tray = createTrayMesh(INNER_W, INNER_H, WALL_HEIGHT, WALL_THICK, CORNER_R);
  binGroup.add(tray);

  const rng = createRng(90210);
  // Rich, realistic damp earthworm palette (deep rose, earth-red, dusky mauve, warm salmon)
  const palette = [
    new THREE.Color('#b84f56'),
    new THREE.Color('#a3433f'),
    new THREE.Color('#9e4759'),
    new THREE.Color('#c4605c'),
    new THREE.Color('#8f393e'),
  ];

  const clampInsideTray = (x, y, margin) => {
    const hw = HALF_W - margin;
    const hh = HALF_H - margin;
    let cx = clamp(x, -hw, hw);
    let cy = clamp(y, -hh, hh);

    const cr = Math.max(0.05, CORNER_R - margin);
    const ix = hw - cr;
    const iy = hh - cr;
    if (Math.abs(cx) > ix && Math.abs(cy) > iy) {
      const sx = Math.sign(cx);
      const sy = Math.sign(cy);
      const dx = cx - sx * ix;
      const dy = cy - sy * iy;
      const d = Math.hypot(dx, dy);
      if (d > cr) {
        cx = sx * ix + (dx / d) * cr;
        cy = sy * iy + (dy / d) * cr;
      }
    }
    return [cx, cy];
  };

  const worms = [];

  for (let w = 0; w < WORM_COUNT; w++) {
    const layer = Math.floor((w / WORM_COUNT) * 4);
    const radius = 0.084 + rng() * 0.032;
    const segLen = 0.125 + rng() * 0.032; // ~2.6..3.3 total length across 22 supple nodes
    const baseColor = palette[w % palette.length].clone();
    baseColor.offsetHSL((rng() - 0.5) * 0.025, (rng() - 0.5) * 0.07, (rng() - 0.5) * 0.05);

    const spreadX = (HALF_W - 0.65) * (0.22 + 0.78 * Math.sqrt(rng()));
    const spreadY = (HALF_H - 0.62) * (0.22 + 0.78 * Math.sqrt(rng()));
    const startAng = rng() * Math.PI * 2;
    const cx = Math.cos(startAng) * spreadX * 0.76;
    const cy = Math.sin(startAng) * spreadY * 0.76;

    // Lush, lazy, curvy S-waves, C-coils, and organic loops (not stiff straight sticks!)
    let heading = rng() * Math.PI * 2;
    const turnBias = (rng() - 0.5) * 0.24;
    const waveAmp = 0.22 + rng() * 0.24;
    const waveFreq = 0.34 + rng() * 0.24;
    const wavePhase = rng() * Math.PI * 2;
    const restZ = radius + layer * 0.135 + rng() * 0.025;

    const pos = new Float32Array(PHYSICS_NODES * 3);
    const prev = new Float32Array(PHYSICS_NODES * 3);
    const restPos = new Float32Array(PHYSICS_NODES * 3);
    const nodeExcite = new Float32Array(PHYSICS_NODES);

    const rawPts = [];
    let px = 0;
    let py = 0;
    for (let i = 0; i < PHYSICS_NODES; i++) {
      rawPts.push([px, py]);
      heading += turnBias + Math.sin(i * waveFreq + wavePhase) * waveAmp;
      px += Math.cos(heading) * segLen;
      py += Math.sin(heading) * segLen;
    }
    let avgX = 0;
    let avgY = 0;
    for (const pt of rawPts) {
      avgX += pt[0];
      avgY += pt[1];
    }
    avgX /= PHYSICS_NODES;
    avgY /= PHYSICS_NODES;

    for (let i = 0; i < PHYSICS_NODES; i++) {
      const [fx, fy] = clampInsideTray(
        rawPts[i][0] - avgX + cx,
        rawPts[i][1] - avgY + cy,
        radius + 0.08
      );
      const fz = restZ + Math.sin(i * 0.38 + w) * 0.025;
      pos[i * 3] = fx;
      pos[i * 3 + 1] = fy;
      pos[i * 3 + 2] = fz;
      prev[i * 3] = fx;
      prev[i * 3 + 1] = fy;
      prev[i * 3 + 2] = fz;
      restPos[i * 3] = fx;
      restPos[i * 3 + 1] = fy;
      restPos[i * 3 + 2] = fz;
    }

    worms.push({
      id: w,
      layer,
      radius,
      segLen,
      baseColor,
      pos,
      prev,
      restPos,
      nodeExcite,
      excite: 0,
      flubberPhase: rng() * Math.PI * 2,
      flubberFreq: 9.5 + rng() * 4.5,
      dirty: true,
    });
  }

  // Smooth, heavily-damped PBD constraint & 3D worm-on-worm collision solver.
  // Preserves lush organic curves (NO straightening Laplacian!) and absorbs collision recoil
  // so disturbed worms settle smoothly back to complete stillness instead of jittering endlessly.
  const spatialMap = new Map();
  const CELL_SIZE = 0.26;

  const resolveWormPileStep = (dt, absorbRecoil) => {
    // 1. Segment length + soft hairpin guard (allows curvy loops & coils, prevents sharp 180° kinks!)
    for (let w = 0; w < WORM_COUNT; w++) {
      const worm = worms[w];
      const p = worm.pos;
      const pr = worm.prev;
      const segLen = worm.segLen;

      // Length constraint
      for (let i = 0; i < PHYSICS_NODES - 1; i++) {
        const i3 = i * 3;
        const j3 = i3 + 3;
        const dx = p[j3] - p[i3];
        const dy = p[j3 + 1] - p[i3 + 1];
        const dz = p[j3 + 2] - p[i3 + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        const diff = ((d - segLen) / d) * 0.46;
        const ox = dx * diff;
        const oy = dy * diff;
        const oz = dz * diff;
        p[i3] += ox;
        p[i3 + 1] += oy;
        p[i3 + 2] += oz;
        p[j3] -= ox;
        p[j3 + 1] -= oy;
        p[j3 + 2] -= oz;
        if (absorbRecoil) {
          pr[i3] += ox * 0.35;
          pr[i3 + 1] += oy * 0.35;
          pr[i3 + 2] += oz * 0.35;
          pr[j3] -= ox * 0.35;
          pr[j3 + 1] -= oy * 0.35;
          pr[j3 + 2] -= oz * 0.35;
        }
      }

      // Soft 2-hop hairpin guard ONLY (1.42 allows supple ~90° curves without straightening worms into sticks!)
      const minTwoHop = segLen * 1.42;
      for (let i = 0; i < PHYSICS_NODES - 2; i++) {
        const i3 = i * 3;
        const k3 = (i + 2) * 3;
        const dx = p[k3] - p[i3];
        const dy = p[k3 + 1] - p[i3 + 1];
        const dz = p[k3 + 2] - p[i3 + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        if (d < minTwoHop) {
          const push = ((minTwoHop - d) / d) * 0.20;
          const ox = dx * push;
          const oy = dy * push;
          const oz = dz * push;
          p[i3] -= ox;
          p[i3 + 1] -= oy;
          p[i3 + 2] -= oz;
          p[k3] += ox;
          p[k3 + 1] += oy;
          p[k3 + 2] += oz;
          if (absorbRecoil) {
            pr[i3] -= ox * 0.55;
            pr[i3 + 1] -= oy * 0.55;
            pr[i3 + 2] -= oz * 0.55;
            pr[k3] += ox * 0.55;
            pr[k3 + 1] += oy * 0.55;
            pr[k3 + 2] += oz * 0.55;
          }
        }
      }
    }

    // 2. Worm-on-worm 3D stacking collisions via spatial hash grid
    spatialMap.clear();
    for (let w = 0; w < WORM_COUNT; w++) {
      const p = worms[w].pos;
      for (let i = 0; i < PHYSICS_NODES; i++) {
        const cx = Math.floor(p[i * 3] / CELL_SIZE);
        const cy = Math.floor(p[i * 3 + 1] / CELL_SIZE);
        const key = (cx + 128) * 256 + (cy + 128);
        let bucket = spatialMap.get(key);
        if (!bucket) {
          bucket = [];
          spatialMap.set(key, bucket);
        }
        bucket.push(w * 32 + i);
      }
    }

    for (let w = 0; w < WORM_COUNT; w++) {
      const wormA = worms[w];
      const pA = wormA.pos;
      const prA = wormA.prev;
      const rA = wormA.radius;

      for (let i = 0; i < PHYSICS_NODES; i++) {
        const i3 = i * 3;
        const ax = pA[i3];
        const ay = pA[i3 + 1];
        const az = pA[i3 + 2];
        const cx = Math.floor(ax / CELL_SIZE);
        const cy = Math.floor(ay / CELL_SIZE);

        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const bucket = spatialMap.get((cx + ox + 128) * 256 + (cy + oy + 128));
            if (!bucket) continue;

            for (let b = 0; b < bucket.length; b++) {
              const packed = bucket[b];
              const wB = packed >> 5;
              const j = packed & 31;
              if (wB <= w) continue;

              const wormB = worms[wB];
              const pB = wormB.pos;
              const prB = wormB.prev;
              const j3 = j * 3;
              const minD = (rA + wormB.radius) * 0.92;

              const dx = pB[j3] - ax;
              const dy = pB[j3 + 1] - ay;
              const dz = pB[j3 + 2] - az;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 >= minD * minD) continue;

              const d = Math.sqrt(d2) || 1e-4;
              const overlap = (minD - d) * 0.36;

              const nx = dx / d;
              const ny = dy / d;
              let nz = dz / d;
              if (Math.abs(dz) < 0.015) {
                nz = wormB.layer >= wormA.layer ? 0.65 : -0.65;
              }

              const sx = nx * overlap * 0.78;
              const sy = ny * overlap * 0.78;
              const sz = nz * overlap * 0.92;

              pA[i3] -= sx;
              pA[i3 + 1] -= sy;
              pA[i3 + 2] -= sz;
              pB[j3] += sx;
              pB[j3 + 1] += sy;
              pB[j3 + 2] += sz;

              // Absorb 80% of collision shift into prev -> slimy damped contact, ZERO perpetual buzzing!
              if (absorbRecoil) {
                prA[i3] -= sx * 0.80;
                prA[i3 + 1] -= sy * 0.80;
                prA[i3 + 2] -= sz * 0.80;
                prB[j3] += sx * 0.80;
                prB[j3 + 1] += sy * 0.80;
                prB[j3 + 2] += sz * 0.80;
                if (overlap > 0.022 && (wormA.excite > 0.08 || wormB.excite > 0.08)) {
                  wormA.dirty = true;
                  wormB.dirty = true;
                }
              }
            }
          }
        }
      }
    }

    // 3. Soft damped tray wall & soil floor containment
    for (let w = 0; w < WORM_COUNT; w++) {
      const worm = worms[w];
      if (absorbRecoil && !worm.dirty && worm.excite < 0.012) continue;
      const p = worm.pos;
      const pr = worm.prev;
      const r = worm.radius;
      const maxZ = WALL_HEIGHT - r * 0.5;
      for (let i = 0; i < PHYSICS_NODES; i++) {
        const i3 = i * 3;
        const oldX = p[i3];
        const oldY = p[i3 + 1];
        const [cx, cy] = clampInsideTray(oldX, oldY, r + 0.04);
        p[i3] = cx;
        p[i3 + 1] = cy;
        const newZ = clamp(p[i3 + 2] - 0.45 * dt, r * 0.88, maxZ);
        if (absorbRecoil) {
          if (cx !== oldX) pr[i3] = cx;
          if (cy !== oldY) pr[i3 + 1] = cy;
          pr[i3 + 2] += (newZ - p[i3 + 2]) * 0.92;
        }
        p[i3 + 2] = newZ;
      }
    }
  };

  // Gentle 16-step pre-settle keeps lush coiled S-curves intact while separating overlaps cleanly
  for (let step = 0; step < 16; step++) {
    resolveWormPileStep(0.016, false);
  }
  for (let w = 0; w < WORM_COUNT; w++) {
    const worm = worms[w];
    worm.prev.set(worm.pos);
    worm.restPos.set(worm.pos);
    worm.excite = 0;
    worm.dirty = true;
  }

  // ========== SINGLE MERGED SMOOTH SPLINE GEOMETRY FOR ALL 48 WORMS (1 DRAW CALL!) ==========
  const vertsPerWorm = RENDER_RINGS * RING_STRIDE;
  const totalVerts = WORM_COUNT * vertsPerWorm;
  const quadsPerWorm = (RENDER_RINGS - 1) * RADIAL_SEGS;
  const totalIndices = WORM_COUNT * quadsPerWorm * 6;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIndices);

  // Smooth hemispherical rounded head/tail dome caps + gentle clitellum band swell
  const profileRadii = new Float32Array(RENDER_RINGS);
  for (let i = 0; i < RENDER_RINGS; i++) {
    const t = i / (RENDER_RINGS - 1);
    let rScale = 1.0;
    if (i === 0 || i === RENDER_RINGS - 1) {
      rScale = 0.005;
    } else if (t < 0.085) {
      const f = t / 0.085;
      rScale = Math.sqrt(Math.max(0, 1 - (1 - f) * (1 - f)));
    } else if (t > 0.915) {
      const f = (1 - t) / 0.085;
      rScale = Math.sqrt(Math.max(0, 1 - (1 - f) * (1 - f)));
    }
    const clit = smoothstep(0.21, 0.255, t) * (1 - smoothstep(0.315, 0.36, t));
    profileRadii[i] = rScale * (1 + clit * 0.14);
  }

  const cosRing = new Float32Array(RING_STRIDE);
  const sinRing = new Float32Array(RING_STRIDE);
  for (let j = 0; j <= RADIAL_SEGS; j++) {
    const a = (j === RADIAL_SEGS ? 0 : j / RADIAL_SEGS) * Math.PI * 2;
    cosRing[j] = Math.cos(a);
    sinRing[j] = Math.sin(a);
  }

  let idxCursor = 0;
  for (let w = 0; w < WORM_COUNT; w++) {
    const vBase = w * vertsPerWorm;
    const baseCol = worms[w].baseColor;

    for (let i = 0; i < RENDER_RINGS; i++) {
      const vCoord = i / (RENDER_RINGS - 1);
      for (let j = 0; j <= RADIAL_SEGS; j++) {
        const vi = vBase + i * RING_STRIDE + j;
        uvs[vi * 2] = j / RADIAL_SEGS;
        uvs[vi * 2 + 1] = vCoord;
        colors[vi * 3] = baseCol.r;
        colors[vi * 3 + 1] = baseCol.g;
        colors[vi * 3 + 2] = baseCol.b;
      }
    }

    for (let i = 0; i < RENDER_RINGS - 1; i++) {
      for (let j = 0; j < RADIAL_SEGS; j++) {
        const a = vBase + i * RING_STRIDE + j;
        const b = vBase + (i + 1) * RING_STRIDE + j;
        const c = vBase + (i + 1) * RING_STRIDE + (j + 1);
        const d = vBase + i * RING_STRIDE + (j + 1);
        // Outward winding: (a->d) x (a->b) = B x T = +N
        indices[idxCursor++] = a;
        indices[idxCursor++] = d;
        indices[idxCursor++] = b;
        indices[idxCursor++] = b;
        indices[idxCursor++] = d;
        indices[idxCursor++] = c;
      }
    }
  }

  const wormsGeom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);

  wormsGeom.setAttribute('position', posAttr);
  wormsGeom.setAttribute('normal', normAttr);
  wormsGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  wormsGeom.setAttribute('color', colAttr);
  wormsGeom.setIndex(new THREE.BufferAttribute(indices, 1));

  const { albedoMap, roughnessMap, bumpMap } = createWormTextures();
  const wormsMat = new THREE.MeshPhysicalMaterial({
    map: albedoMap,
    roughnessMap,
    bumpMap,
    bumpScale: 0.022,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.03,
    clearcoat: 0.72,
    clearcoatRoughness: 0.19,
    reflectivity: 0.88,
    envMapIntensity: 0.65,
    sheen: 0.22,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color('#ffbbc4'),
  });

  const wormsMesh = new THREE.Mesh(wormsGeom, wormsMat);
  wormsMesh.name = 'worms-pile';
  wormsMesh.frustumCulled = false;
  binGroup.add(wormsMesh);

  // Reusable buffers for Catmull-Rom ring sampling
  const ringCenters = Array.from({ length: RENDER_RINGS }, () => new THREE.Vector3());
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const prevT = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const qRot = new THREE.Quaternion();

  const rebuildWormMesh = (w) => {
    const worm = worms[w];
    const p = worm.pos;
    const baseR = worm.radius;
    const baseCol = worm.baseColor;
    const vBase = w * vertsPerWorm;

    // Evaluate silky Catmull-Rom spine across all 44 render rings!
    for (let i = 0; i < RENDER_RINGS; i++) {
      sampleCatmullRom(p, PHYSICS_NODES, i / (RENDER_RINGS - 1), ringCenters[i]);
    }

    for (let i = 0; i < RENDER_RINGS; i++) {
      const curr = ringCenters[i];
      if (i === 0) {
        T.subVectors(ringCenters[1], curr);
      } else if (i === RENDER_RINGS - 1) {
        T.subVectors(curr, ringCenters[i - 1]);
      } else {
        T.subVectors(ringCenters[i + 1], ringCenters[i - 1]);
      }
      if (T.lengthSq() < 1e-8) T.set(1, 0, 0);
      else T.normalize();

      if (i === 0) {
        B.set(0, 0, 1);
        N.crossVectors(B, T);
        if (N.lengthSq() < 1e-5) N.set(1, 0, 0);
        else N.normalize();
        B.crossVectors(T, N).normalize();
      } else {
        axis.crossVectors(prevT, T);
        const sinA = axis.length();
        if (sinA > 1e-6) {
          axis.divideScalar(sinA);
          const angle = Math.acos(clamp(prevT.dot(T), -1, 1));
          qRot.setFromAxisAngle(axis, angle);
          N.applyQuaternion(qRot);
        }
        N.addScaledVector(T, -N.dot(T)).normalize();
        B.crossVectors(T, N).normalize();
      }
      prevT.copy(T);

      // Rich pile depth AO so deeper buried worms shade naturally underneath upper worms
      const depthAO = clamp(0.60 + curr.z * 0.78, 0.54, 1.04);
      const rCol = baseCol.r * depthAO;
      const gCol = baseCol.g * depthAO;
      const bCol = baseCol.b * depthAO;

      const ringR = baseR * profileRadii[i];

      for (let j = 0; j <= RADIAL_SEGS; j++) {
        const ca = cosRing[j];
        const sa = sinRing[j];
        const nx = N.x * ca + B.x * sa;
        const ny = N.y * ca + B.y * sa;
        const nz = N.z * ca + B.z * sa;

        const vi = vBase + i * RING_STRIDE + j;
        const v3 = vi * 3;

        positions[v3] = curr.x + nx * ringR;
        positions[v3 + 1] = curr.y + ny * ringR;
        positions[v3 + 2] = curr.z + nz * ringR;

        if (i === 0) {
          normals[v3] = -T.x;
          normals[v3 + 1] = -T.y;
          normals[v3 + 2] = -T.z;
        } else if (i === RENDER_RINGS - 1) {
          normals[v3] = T.x;
          normals[v3 + 1] = T.y;
          normals[v3 + 2] = T.z;
        } else {
          normals[v3] = nx;
          normals[v3 + 1] = ny;
          normals[v3 + 2] = nz;
        }

        colors[v3] = rCol;
        colors[v3 + 1] = gCol;
        colors[v3 + 2] = bCol;
      }
    }
  };

  for (let w = 0; w < WORM_COUNT; w++) {
    rebuildWormMesh(w);
  }
  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;
  colAttr.needsUpdate = true;

  // ========== CURSOR PLOWING & FLUBBERING INTERACTION ==========
  let hasCursor = false;
  const cursorLocal = new THREE.Vector3();
  const prevCursorLocal = new THREE.Vector3();
  const cursorVelLocal = new THREE.Vector3();
  const invBinMat = new THREE.Matrix4();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camForward = new THREE.Vector3();
  const lastWorldCenter = new THREE.Vector3();
  let simTime = 0;

  const updatePlacement = () => {
    camera.updateMatrixWorld(true);
    camera.matrixWorld.extractBasis(camRight, camUp, camForward);

    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const baseScale = aspect < 0.85 ? 1.12 * (aspect / 0.85) : 1.12;
    const scale = clamp(baseScale, 0.54, 1.2);

    binGroup.position.copy(lastWorldCenter);
    const basisMat = new THREE.Matrix4().makeBasis(camRight, camUp, camForward);
    binGroup.quaternion.setFromRotationMatrix(basisMat);
    binGroup.rotateX(-0.12);
    binGroup.scale.setScalar(scale);
    binGroup.updateMatrixWorld(true);
  };

  const disturbWormsAt = (lx, ly, vx, vy, radius, pushStrength, exciteBoost) => {
    if (Math.abs(lx) > HALF_W + 0.45 || Math.abs(ly) > HALF_H + 0.45) return;

    const r2 = radius * radius;
    const speed = Math.hypot(vx, vy);

    for (let w = 0; w < WORM_COUNT; w++) {
      const worm = worms[w];
      const p = worm.pos;
      const pr = worm.prev;
      let hitWorm = false;

      for (let i = 0; i < PHYSICS_NODES; i++) {
        const i3 = i * 3;
        const dx = p[i3] - lx;
        const dy = p[i3 + 1] - ly;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;

        const d = Math.sqrt(d2) || 1e-4;
        const falloff = smoothstep(radius, 0, d);
        const nx = dx / d;
        const ny = dy / d;

        const shove = falloff * pushStrength;
        const pushX = nx * shove + vx * falloff * 0.12;
        const pushY = ny * shove + vy * falloff * 0.12;
        const liftZ = falloff * Math.min(0.12, 0.035 + speed * 0.025);

        p[i3] += pushX;
        p[i3 + 1] += pushY;
        p[i3 + 2] += liftZ;
        pr[i3] -= pushX * 0.30;
        pr[i3 + 1] -= pushY * 0.30;

        worm.nodeExcite[i] = Math.min(1.0, worm.nodeExcite[i] + falloff * exciteBoost);
        hitWorm = true;
      }

      if (hitWorm) {
        worm.excite = Math.min(1.0, Math.max(worm.excite, exciteBoost));
        worm.dirty = true;
      }
    }
  };

  return {
    group: rootGroup,

    setResponsiveScale() {
      updatePlacement();
    },

    placeAtWorldCenter(worldCenter) {
      lastWorldCenter.copy(worldCenter);
      updatePlacement();
      hasCursor = false;

      for (let w = 0; w < WORM_COUNT; w++) {
        const worm = worms[w];
        worm.pos.set(worm.restPos);
        worm.prev.set(worm.restPos);
        worm.nodeExcite.fill(0);
        worm.excite = 0;
        rebuildWormMesh(w);
      }
      posAttr.needsUpdate = true;
      normAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    },

    giveEntranceImpulse() {
      // Calm still pile at rest until cursor moves through them!
    },

    setTargetWorld(worldPos) {
      binGroup.updateMatrixWorld(true);
      invBinMat.copy(binGroup.matrixWorld).invert();
      cursorLocal.copy(worldPos).applyMatrix4(invBinMat);

      if (!hasCursor) {
        prevCursorLocal.copy(cursorLocal);
        hasCursor = true;
        return;
      }

      cursorVelLocal.subVectors(cursorLocal, prevCursorLocal);
      const stepDist = Math.hypot(cursorVelLocal.x, cursorVelLocal.y);
      prevCursorLocal.copy(cursorLocal);

      if (stepDist > 0.012 && stepDist < 4.5) {
        const speedBoost = clamp(0.065 + stepDist * 0.28, 0.065, 0.22);
        const exciteVal = clamp(0.45 + stepDist * 1.35, 0.45, 1.0);
        const samples = Math.min(6, Math.max(1, Math.ceil(stepDist / 0.22)));
        const startX = cursorLocal.x - cursorVelLocal.x;
        const startY = cursorLocal.y - cursorVelLocal.y;
        for (let s = 1; s <= samples; s++) {
          const frac = s / samples;
          disturbWormsAt(
            startX + cursorVelLocal.x * frac,
            startY + cursorVelLocal.y * frac,
            cursorVelLocal.x / samples,
            cursorVelLocal.y / samples,
            0.80,
            speedBoost / Math.sqrt(samples),
            exciteVal
          );
        }
      }
    },

    handlePointerDownWorld(worldPos) {
      binGroup.updateMatrixWorld(true);
      invBinMat.copy(binGroup.matrixWorld).invert();
      cursorLocal.copy(worldPos).applyMatrix4(invBinMat);
      prevCursorLocal.copy(cursorLocal);
      hasCursor = true;
      disturbWormsAt(cursorLocal.x, cursorLocal.y, 0, 0, 0.98, 0.24, 1.0);
    },

    update(dt) {
      const clampedDt = Math.min(Math.max(dt, 0.0001), 0.033);
      simTime += clampedDt;

      let anyActive = false;

      for (let w = 0; w < WORM_COUNT; w++) {
        const worm = worms[w];
        const p = worm.pos;
        const pr = worm.prev;

        let maxDisp2 = 0;
        for (let i = 0; i < PHYSICS_NODES; i++) {
          const i3 = i * 3;
          const vx = p[i3] - pr[i3];
          const vy = p[i3 + 1] - pr[i3 + 1];
          const vz = p[i3 + 2] - pr[i3 + 2];
          const d2 = vx * vx + vy * vy + vz * vz;
          if (d2 > maxDisp2) maxDisp2 = d2;
        }

        if (worm.excite < 0.012 && maxDisp2 < 4e-6 && !worm.dirty) {
          continue;
        }
        anyActive = true;

        // Heavy slimy viscous damping on damp earth (settles cleanly in ~0.8-1.2s, never jitters endlessly!)
        const damp = Math.pow(0.045, clampedDt * 2.4); // ~0.62 at 60fps, framerate-independent!

        for (let i = 0; i < PHYSICS_NODES; i++) {
          const i3 = i * 3;
          const cx = p[i3];
          const cy = p[i3 + 1];
          const cz = p[i3 + 2];

          let vx = (cx - pr[i3]) * damp;
          let vy = (cy - pr[i3 + 1]) * damp;
          let vz = (cz - pr[i3 + 2]) * damp;

          // Static slime friction deadband stops micro-jitter cold
          if (vx * vx + vy * vy + vz * vz < 9e-6) {
            vx = 0;
            vy = 0;
            vz = 0;
          }

          pr[i3] = cx;
          pr[i3 + 1] = cy;
          pr[i3 + 2] = cz;

          // Smooth fleshy flubber squirm ONLY while excited by cursor contact, fading cleanly to 0!
          const ne = Math.max(worm.excite * 0.55, worm.nodeExcite[i]);
          if (ne > 0.025 && i > 0 && i < PHYSICS_NODES - 1) {
            const tx = p[i3 + 3] - p[i3 - 3];
            const ty = p[i3 + 4] - p[i3 - 2];
            const tLen = Math.hypot(tx, ty) || 1;
            const perpX = -ty / tLen;
            const perpY = tx / tLen;
            const wave = Math.sin(simTime * worm.flubberFreq - i * 0.55 + worm.flubberPhase);
            const flubAmp = ne * 0.014 * Math.sin((i / (PHYSICS_NODES - 1)) * Math.PI);
            vx += perpX * wave * flubAmp;
            vy += perpY * wave * flubAmp;
            vz += Math.cos(simTime * worm.flubberFreq * 0.7 - i * 0.45) * flubAmp * 0.18;
          }

          const vMag = Math.hypot(vx, vy, vz);
          if (vMag > 0.15) {
            const sc = 0.15 / vMag;
            vx *= sc;
            vy *= sc;
            vz *= sc;
          }

          p[i3] = cx + vx;
          p[i3 + 1] = cy + vy;
          p[i3 + 2] = cz + vz;

          // Brisk smooth decay so worms stop writhing ~1s after cursor leaves
          worm.nodeExcite[i] *= Math.exp(-clampedDt * 3.1);
          if (worm.nodeExcite[i] < 0.01) worm.nodeExcite[i] = 0;
        }

        worm.excite *= Math.exp(-clampedDt * 2.5);
        if (worm.excite < 0.012 && maxDisp2 < 8e-6) {
          worm.excite = 0;
          worm.nodeExcite.fill(0);
          worm.prev.set(worm.pos);
          worm.dirty = false;
        } else {
          worm.dirty = true;
        }
      }

      if (anyActive) {
        const iterations = 3;
        for (let iter = 0; iter < iterations; iter++) {
          resolveWormPileStep(clampedDt / iterations, true);
        }

        for (let w = 0; w < WORM_COUNT; w++) {
          if (worms[w].dirty || worms[w].excite > 0.012) {
            rebuildWormMesh(w);
          }
        }
        posAttr.needsUpdate = true;
        normAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
      }
    },

    getSplashAnchor(outVec) {
      binGroup.updateMatrixWorld(true);
      if (hasCursor) {
        outVec.copy(cursorLocal).applyMatrix4(binGroup.matrixWorld);
      } else {
        binGroup.getWorldPosition(outVec);
      }
      return outVec;
    },
  };
}
