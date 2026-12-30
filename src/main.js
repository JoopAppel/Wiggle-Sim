import * as THREE from 'three';
import { createStudioEnvMap } from './envMap.js';
import { createBackdrop } from './backdrop.js';
import { createRiggedBanana } from './bananaModel.js';
import { WiggleBone } from './wiggleBone.js';
import { createDropletSplash } from './droplets.js';
import { loadRiggedModelFromUrl } from './modelLoader.js';
import { loadAnatomyGhostActor } from './anatomyGhost.js';
import { createPunchingBagActor } from './punchingBag.js';
import { createWormBinActor } from './wormBin.js';
import { loadWaterGameActor } from './waterGame.js';
import { loadBirdFlockActor } from './birdFlock.js';
import { loadHamburgerActor } from './hamburger.js';

const DEG2RAD = Math.PI / 180;

const MODEL_CATALOG = [
  {
    id: 'banana',
    name: 'Banana',
    emoji: '🍌',
    type: 'procedural-banana',
    theme: {
      title: '🍌',
      themeColor: '#5c3600',
      bodyBg: '#8a5500',
      backdrop: ['#eb9800', '#6b3800', '#1c0d00'],
      lights: {
        ambient: [0xfff1cc, 0.92],
        keyRim: [0xfff3b0, 3.8],
        coolRim: [0x1ff5ff, 2.9],
        warmBack: [0xff9200, 2.8],
        frontFill: [0xfff7dd, 0.72],
      },
    },
  },
  {
    id: 'skelet',
    name: 'Skeleton',
    emoji: '💀',
    type: 'url',
    url: './skelet-rigged.zip',
    loaderOptions: {
      targetSize: 4.25,
      fallbackColor: '#ece0c8',
      fallbackSheen: '#a3ebff',
      initialRotationY: 0.14,
      initialRotationZ: -0.08,
    },
    theme: {
      title: '💀',
      themeColor: '#102838',
      bodyBg: '#162f40',
      backdrop: ['#26758c', '#102c42', '#060a14'],
      lights: {
        ambient: [0xcce4ff, 0.45],
        keyRim: [0xdaf6ff, 4.4],
        coolRim: [0x3ef7ff, 3.8],
        warmBack: [0x8c52ff, 3.4],
        frontFill: [0xfff6e5, 0.65],
      },
    },
  },
  {
    id: 'octopus',
    name: 'Octopus',
    emoji: '🐙',
    type: 'url',
    url: './models/octopus-rigged.glb',
    loaderOptions: {
      anchorBoneName: 'Head',
      targetSize: 5.0,
      envMapIntensity: 0.48,
      initialRotationX: 0.26,
      initialRotationY: Math.PI - 0.62,
      cameraPitchDeg: -10,
      restUpOffset: 0.65,
    },
    theme: {
      title: '🐙',
      themeColor: '#2d0c4e',
      bodyBg: '#3a1061',
      backdrop: ['#8a1e7a', '#2b0d4c', '#090314'],
      lights: {
        ambient: [0xe6d6ff, 0.72],
        keyRim: [0xff9be6, 4.0],
        coolRim: [0x14f1ff, 4.2],
        warmBack: [0xff6b35, 3.0],
        frontFill: [0xfff2e8, 0.95],
      },
    },
  },
  {
    id: 'anatomy',
    name: 'Anatomy',
    emoji: '🧬',
    type: 'anatomy-ghost',
    url: './models/anatomy-layers.glb',
    theme: {
      title: '🧬',
      themeColor: '#360a18',
      bodyBg: '#470d20',
      backdrop: ['#8f1833', '#2e0917', '#0a0308'],
      lights: {
        ambient: [0xffe6e6, 0.62],
        keyRim: [0xffd8c2, 4.2],
        coolRim: [0x38e8ff, 3.8],
        warmBack: [0xff2e54, 3.6],
        frontFill: [0xfff6f0, 0.92],
      },
    },
  },
  {
    id: 'punching-bag',
    name: 'Punching Bag',
    emoji: '🥊',
    type: 'punching-bag',
    hasBagSliders: true,
    theme: {
      title: '🥊',
      themeColor: '#3d070a',
      bodyBg: '#4d0a0e',
      backdrop: ['#9e141b', '#36070b', '#0a0203'],
      lights: {
        ambient: [0xffeae6, 0.72],
        keyRim: [0xfff0d6, 4.4],
        coolRim: [0x38e5ff, 3.0],
        warmBack: [0xff2a36, 3.6],
        frontFill: [0xfff6f2, 1.05],
      },
    },
  },
  {
    id: 'worm-bin',
    name: 'Worm Bin',
    emoji: '🪱',
    type: 'worm-bin',
    theme: {
      title: '🪱',
      themeColor: '#1a2912',
      bodyBg: '#223618',
      backdrop: ['#4c702e', '#1f3014', '#080d05'],
      lights: {
        ambient: [0xeaf0e0, 0.65],
        keyRim: [0xfff0d4, 3.0],
        coolRim: [0x68f0b0, 1.8],
        warmBack: [0xff9075, 2.0],
        frontFill: [0xfff4ed, 0.72],
      },
    },
  },
  {
    id: 'water-game',
    name: 'Water Game',
    emoji: '🐟',
    type: 'water-game',
    url: './models/water-fish.glb',
    theme: {
      title: '🐟',
      themeColor: '#074259',
      bodyBg: '#0b5c78',
      backdrop: ['#19a9cc', '#0a4866', '#041421'],
      lights: {
        ambient: [0xdcf6ff, 0.65],
        keyRim: [0xffffff, 3.2],
        coolRim: [0x4ff5ff, 2.8],
        warmBack: [0x66ff55, 1.8],
        frontFill: [0xffffff, 0.82],
      },
    },
  },
  {
    id: 'bird-flock',
    name: 'Bird Flock',
    emoji: '🐦',
    type: 'bird-flock',
    url: './models/bird-animated.glb',
    theme: {
      title: '🐦',
      themeColor: '#0e3c78',
      bodyBg: '#16529c',
      backdrop: ['#56b8ff', '#1b64b8', '#081e47'],
      lights: {
        ambient: [0xdff3ff, 0.96],
        keyRim: [0xfff6dc, 3.6],
        coolRim: [0x6ce3ff, 2.4],
        warmBack: [0xffe49e, 2.0],
        frontFill: [0xffffff, 1.35],
      },
    },
  },
  {
    id: 'hamburger',
    name: 'Hamburger',
    emoji: '🍔',
    type: 'hamburger',
    url: './models/hamburger-layers.glb',
    theme: {
      title: '🍔',
      themeColor: '#5c1f08',
      bodyBg: '#7a2b0d',
      backdrop: ['#e06a1b', '#5e2009', '#160602'],
      lights: {
        ambient: [0xfff0d9, 0.85],
        keyRim: [0xfff4d4, 3.9],
        coolRim: [0x45e8ff, 2.2],
        warmBack: [0xff8424, 2.8],
        frontFill: [0xfff7eb, 1.15],
      },
    },
  },
];

function setFaviconEmoji(emoji) {
  const link = document.getElementById('favicon');
  if (!link) return;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${emoji}</text></svg>`;
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Wraps the procedural 5-bone glossy banana in the same actor interface as loaded models.
 */
function createBananaActor(camera) {
  const banana = createRiggedBanana();
  const rootGroup = new THREE.Group();
  rootGroup.add(banana.mesh);

  const [rootBone, bone1, bone2, bone3, bone4] = banana.bones;
  const restRootQuat = new THREE.Quaternion();
  const invGroupMat = new THREE.Matrix4();
  const targetLocalPos = new THREE.Vector3();
  const centerWorldOffset = new THREE.Vector3();
  const grabWorldOffset = new THREE.Vector3();
  const tmpWorld = new THREE.Vector3();

  const orientRoot = () => {
    rootBone.lookAt(camera.position);
    rootBone.rotateX(-20 * DEG2RAD);
  };

  orientRoot();
  restRootQuat.copy(rootBone.quaternion);

  const updateOffsets = () => {
    centerWorldOffset
      .copy(banana.visualCenterOffset)
      .multiplyScalar(rootGroup.scale.x)
      .applyQuaternion(restRootQuat);
    grabWorldOffset.copy(centerWorldOffset).multiplyScalar(0.68);
  };

  const wiggleBones = [
    new WiggleBone(bone1, { stiffness: 520, damping: 18, maxAngle: 0.85 }),
    new WiggleBone(bone2, { stiffness: 440, damping: 16, maxAngle: 0.85 }),
    new WiggleBone(bone3, { stiffness: 900, damping: 32, maxAngle: 0.7 }),
    new WiggleBone(bone4, { stiffness: 1450, damping: 56, maxAngle: 0.55 }),
  ];

  const actor = {
    group: rootGroup,

    setResponsiveScale(aspect) {
      const baseScale = aspect < 0.72 ? 0.96 * (aspect / 0.72) : 0.96;
      rootGroup.scale.setScalar(Math.max(0.55, baseScale));
      updateOffsets();
    },

    placeAtWorldCenter(worldCenter) {
      updateOffsets();
      rootGroup.updateMatrixWorld(true);
      invGroupMat.copy(rootGroup.matrixWorld).invert();
      tmpWorld.copy(worldCenter).sub(centerWorldOffset);
      targetLocalPos.copy(tmpWorld).applyMatrix4(invGroupMat);
      rootBone.position.copy(targetLocalPos);
      orientRoot();
      bone1.quaternion.identity();
      bone2.quaternion.identity();
      bone3.quaternion.identity();
      bone4.quaternion.identity();
      rootGroup.updateMatrixWorld(true);
      wiggleBones.forEach((wb) => wb.reset());
    },

    setTargetWorld(worldPos) {
      rootGroup.updateMatrixWorld(true);
      invGroupMat.copy(rootGroup.matrixWorld).invert();
      tmpWorld.copy(worldPos).sub(grabWorldOffset);
      targetLocalPos.copy(tmpWorld).applyMatrix4(invGroupMat);
    },

    giveEntranceImpulse() {
      wiggleBones[0].velocity.set(1.6, -0.8, 0.5);
      wiggleBones[1].velocity.set(2.4, -1.2, 0.8);
    },

    update(dt) {
      const lerpAlpha = Math.min(20 * dt, 1);
      rootBone.position.lerp(targetLocalPos, lerpAlpha);
      orientRoot();

      bone1.quaternion.identity();
      bone2.quaternion.identity();
      bone3.quaternion.identity();
      bone4.quaternion.identity();

      rootGroup.updateMatrixWorld(true);
      for (let i = 0; i < wiggleBones.length; i++) {
        wiggleBones[i].update(dt);
      }
    },

    getSplashAnchor(outVec) {
      rootGroup.updateMatrixWorld(true);
      return bone4.getWorldPosition(outVec);
    },
  };

  actor.setResponsiveScale(window.innerWidth / Math.max(window.innerHeight, 1));
  return actor;
}

function init() {
  // 1. Renderer
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  // 2. Scene & procedural HDR reflections
  const scene = new THREE.Scene();
  scene.environment = createStudioEnvMap(renderer);

  // 3. Fullscreen radial gradient backdrop
  const backdrop = createBackdrop();
  scene.add(backdrop.mesh);

  // 4. Camera
  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.01,
    500
  );
  camera.position.set(0, 5, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);

  // 5. Dynamic studio rim lights (smoothly cross-faded per model theme)
  const ambientLight = new THREE.AmbientLight(0xfff1cc, 0.92);
  scene.add(ambientLight);

  const keyRimLight = new THREE.DirectionalLight(0xfff3b0, 3.8);
  keyRimLight.position.set(2.2, 2.2, -1.6);
  scene.add(keyRimLight);

  const coolRimLight = new THREE.DirectionalLight(0x1ff5ff, 2.9);
  coolRimLight.position.set(-2.2, 0.4, -2.0);
  scene.add(coolRimLight);

  const warmBackLight = new THREE.DirectionalLight(0xff9200, 2.8);
  warmBackLight.position.set(1.4, -1.6, -2.2);
  scene.add(warmBackLight);

  const frontFillLight = new THREE.DirectionalLight(0xfff7dd, 0.72);
  frontFillLight.position.set(-0.6, 2.8, 5.5);
  scene.add(frontFillLight);

  const lightTargets = {
    ambient: { color: ambientLight.color.clone(), intensity: ambientLight.intensity },
    keyRim: { color: keyRimLight.color.clone(), intensity: keyRimLight.intensity },
    coolRim: { color: coolRimLight.color.clone(), intensity: coolRimLight.intensity },
    warmBack: { color: warmBackLight.color.clone(), intensity: warmBackLight.intensity },
    frontFill: { color: frontFillLight.color.clone(), intensity: frontFillLight.intensity },
  };

  // 6. Invisible 50x50 raycast plane 10 units directly in front of camera
  const camForward = new THREE.Vector3();
  camera.getWorldDirection(camForward);
  const planeCenter = camera.position.clone().addScaledVector(camForward, 10);

  const rayPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(50, 50),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  rayPlane.position.copy(planeCenter);
  rayPlane.quaternion.copy(camera.quaternion);
  rayPlane.updateMatrixWorld(true);
  scene.add(rayPlane);

  // 7. Shake-to-Splash 3D Droplets (💦)
  const droplets = createDropletSplash();
  scene.add(droplets.group);

  // 8. Model management & cache
  const actorCache = new Map();
  let activeModelId = null;
  let activeActor = null;
  let isSwitching = false;
  const lastWorldTarget = planeCenter.clone();

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  const modelBtn = document.getElementById('model-btn');
  const modelBtnIcon = document.getElementById('model-btn-icon');
  const modelMenu = document.getElementById('model-menu');
  const modelListEl = document.getElementById('model-list');
  const toastEl = document.getElementById('toast');
  const bagControlsEl = document.getElementById('bag-controls');
  const sliderStiffness = document.getElementById('slider-stiffness');
  const sliderDamping = document.getElementById('slider-damping');
  const sliderWeight = document.getElementById('slider-weight');
  const valStiffness = document.getElementById('val-stiffness');
  const valDamping = document.getElementById('val-damping');
  const valWeight = document.getElementById('val-weight');

  const syncBagSliders = (visible, actor) => {
    if (!bagControlsEl) return;
    bagControlsEl.classList.toggle('visible', Boolean(visible));
    bagControlsEl.setAttribute('aria-hidden', String(!visible));
    if (visible && actor?.getParams) {
      const p = actor.getParams();
      if (sliderStiffness) sliderStiffness.value = String(Math.round(p.stiffness * 100));
      if (sliderDamping) sliderDamping.value = String(Math.round(p.damping * 100));
      if (sliderWeight) sliderWeight.value = String(Math.round(p.weight * 100));
      if (valStiffness) valStiffness.textContent = `${Math.round(p.stiffness * 100)}%`;
      if (valDamping) valDamping.textContent = `${Math.round(p.damping * 100)}%`;
      if (valWeight) valWeight.textContent = `${Math.round(p.weight * 100)}%`;
    }
  };

  if (bagControlsEl) {
    bagControlsEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    bagControlsEl.addEventListener('pointermove', (e) => e.stopPropagation());
  }

  const bindSlider = (inputEl, valEl, key) => {
    if (!inputEl) return;
    inputEl.addEventListener('input', () => {
      const pct = Number(inputEl.value);
      if (valEl) valEl.textContent = `${pct}%`;
      if (activeActor?.setParam) {
        activeActor.setParam(key, pct / 100);
      }
    });
  };
  bindSlider(sliderStiffness, valStiffness, 'stiffness');
  bindSlider(sliderDamping, valDamping, 'damping');
  bindSlider(sliderWeight, valWeight, 'weight');

  let toastTimer = null;
  const showToast = (msg) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('show');
    }, 3000);
  };

  const applyTheme = (entry, immediate = false) => {
    const theme = entry.theme;
    document.title = theme.title || entry.emoji;
    setFaviconEmoji(entry.emoji);
    if (themeColorMeta) themeColorMeta.setAttribute('content', theme.themeColor);
    document.body.style.backgroundColor = theme.bodyBg;
    if (modelBtnIcon) modelBtnIcon.textContent = entry.emoji;

    backdrop.setTheme(theme.backdrop[0], theme.backdrop[1], theme.backdrop[2], immediate);

    const setLightTarget = (key, lightObj, [hex, intensity]) => {
      lightTargets[key].color.set(hex);
      lightTargets[key].intensity = intensity;
      if (immediate) {
        lightObj.color.copy(lightTargets[key].color);
        lightObj.intensity = intensity;
      }
    };

    setLightTarget('ambient', ambientLight, theme.lights.ambient);
    setLightTarget('keyRim', keyRimLight, theme.lights.keyRim);
    setLightTarget('coolRim', coolRimLight, theme.lights.coolRim);
    setLightTarget('warmBack', warmBackLight, theme.lights.warmBack);
    setLightTarget('frontFill', frontFillLight, theme.lights.frontFill);
  };

  const closeModelMenu = () => {
    if (!modelMenu || !modelBtn) return;
    modelMenu.classList.remove('open');
    modelBtn.setAttribute('aria-expanded', 'false');
  };

  const toggleModelMenu = () => {
    if (!modelMenu || !modelBtn) return;
    const willOpen = !modelMenu.classList.contains('open');
    modelMenu.classList.toggle('open', willOpen);
    modelBtn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) hidePopup();
  };

  const renderModelMenu = () => {
    if (!modelListEl) return;
    modelListEl.innerHTML = '';

    for (const entry of MODEL_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'menuitem';
      btn.className = `model-option${entry.id === activeModelId ? ' active' : ''}`;
      btn.dataset.modelId = entry.id;
      btn.innerHTML = `
        <span class="option-emoji" aria-hidden="true">${entry.emoji}</span>
        <span class="option-name"></span>
        <span class="option-check" aria-hidden="true">✓</span>
      `;
      btn.querySelector('.option-name').textContent = entry.name;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectModel(entry.id);
      });
      modelListEl.appendChild(btn);
    }
  };

  async function selectModel(modelId, { immediate = false } = {}) {
    if (isSwitching || modelId === activeModelId) {
      closeModelMenu();
      return;
    }

    const entry = MODEL_CATALOG.find((m) => m.id === modelId);
    if (!entry) return;

    isSwitching = true;
    closeModelMenu();
    if (modelBtn && !actorCache.has(modelId)) {
      modelBtn.classList.add('loading');
    }

    try {
      let actor = actorCache.get(modelId);
      if (!actor) {
        if (entry.type === 'procedural-banana') {
          actor = createBananaActor(camera);
        } else if (entry.type === 'anatomy-ghost') {
          actor = await loadAnatomyGhostActor(entry.url, camera);
        } else if (entry.type === 'punching-bag') {
          actor = createPunchingBagActor(camera);
        } else if (entry.type === 'worm-bin') {
          actor = createWormBinActor(camera);
        } else if (entry.type === 'water-game') {
          actor = await loadWaterGameActor(entry.url, camera);
        } else if (entry.type === 'bird-flock') {
          actor = await loadBirdFlockActor(entry.url, camera);
        } else if (entry.type === 'hamburger') {
          actor = await loadHamburgerActor(entry.url, camera);
        } else if (entry.type === 'url') {
          actor = await loadRiggedModelFromUrl(entry.url, camera, entry.loaderOptions || {});
        }
        actorCache.set(modelId, actor);
      }

      if (activeActor) {
        if (activeActor.onDeactivate) activeActor.onDeactivate();
        scene.remove(activeActor.group);
      }

      activeActor = actor;
      activeModelId = modelId;
      scene.add(activeActor.group);

      const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
      activeActor.setResponsiveScale(aspect);
      lastWorldTarget.copy(planeCenter);
      activeActor.placeAtWorldCenter(planeCenter);
      activeActor.giveEntranceImpulse();

      applyTheme(entry, immediate);
      syncBagSliders(entry.hasBagSliders, activeActor);
      renderModelMenu();

      if (immediate) {
        droplets.setPrecompileVisible(true);
        renderer.compile(scene, camera);
        droplets.setPrecompileVisible(false);
      }
    } catch (err) {
      console.error('Model load error:', err);
      showToast(err?.message || 'Could not load 3D model');
    } finally {
      isSwitching = false;
      if (modelBtn) modelBtn.classList.remove('loading');
    }
  }

  // Wire top round button
  if (modelBtn) {
    modelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleModelMenu();
    });
    modelBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  if (modelMenu) {
    modelMenu.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModelMenu();
      hidePopup();
    }
  });

  // 9. Pointer tracking & shake velocity detection
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  let isTouchDevice = false;
  let lastPointerX = null;
  let lastPointerY = null;
  let framePointerDelta = 0;
  let smoothedSpeed = 0;
  let shakeArmed = false;

  const isUiTarget = (el) =>
    el &&
    el.closest &&
    Boolean(el.closest('#model-btn, #model-menu, #popup, #more-info, #bag-controls'));

  const updateTargetFromClientXY = (clientX, clientY) => {
    pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(rayPlane, false);
    if (hits.length > 0) {
      lastWorldTarget.copy(hits[0].point);
      if (activeActor) {
        activeActor.setTargetWorld(lastWorldTarget);
      }
    }
  };

  const handlePointerMove = (e) => {
    if (e.pointerType === 'touch') {
      isTouchDevice = true;
    }
    if ((modelMenu && modelMenu.classList.contains('open')) || isUiTarget(e.target)) {
      lastPointerX = null;
      lastPointerY = null;
      return;
    }

    if (lastPointerX !== null && lastPointerY !== null) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      const stepDist = Math.hypot(dx, dy);
      if (stepDist < 420) {
        framePointerDelta += stepDist;
      }
    }
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    updateTargetFromClientXY(e.clientX, e.clientY);
  };

  const handlePointerDown = (e) => {
    if (e.pointerType === 'touch') {
      isTouchDevice = true;
    }
    if (e.target === renderer.domElement) {
      e.preventDefault();
      hidePopup();
      closeModelMenu();
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      updateTargetFromClientXY(e.clientX, e.clientY);
      if (activeActor?.handlePointerDownNdc) {
        activeActor.handlePointerDownNdc(pointerNdc);
      }
      if (activeActor?.handlePointerDownWorld) {
        activeActor.handlePointerDownWorld(lastWorldTarget);
      }
    }
  };

  const handlePointerUp = () => {
    if (activeActor?.handlePointerUp) {
      activeActor.handlePointerUp();
    }
  };

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  window.addEventListener('pointerup', handlePointerUp, { passive: true });
  window.addEventListener('pointercancel', handlePointerUp, { passive: true });
  renderer.domElement.addEventListener('pointerdown', handlePointerDown, { passive: false });

  window.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  window.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // 10. Hint (#more-info) and Credits Modal (#popup) lifecycle matching 🍆.ws
  const moreInfoEl = document.getElementById('more-info');
  const popupEl = document.getElementById('popup');

  function hidePopup() {
    if (popupEl) popupEl.classList.remove('show');
  }

  if (moreInfoEl && popupEl) {
    const autoFadeTimer = window.setTimeout(() => {
      moreInfoEl.style.opacity = '0';
      window.setTimeout(() => {
        moreInfoEl.remove();
      }, 4000);
    }, 2500);

    const openCredits = (e) => {
      e.stopPropagation();
      closeModelMenu();
      window.clearTimeout(autoFadeTimer);
      popupEl.classList.add('show');
      moreInfoEl.classList.add('fast-fade');
      moreInfoEl.style.opacity = '0';
      window.setTimeout(() => {
        moreInfoEl.remove();
      }, 1000);
    };

    moreInfoEl.addEventListener('click', openCredits);
    moreInfoEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openCredits(e);
      }
    });
  }

  // 11. Resize handling
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    backdrop.resize(w, h);
    if (activeActor) {
      activeActor.setResponsiveScale(w / Math.max(h, 1));
    }
  });

  // 12. Start with Banana active
  renderModelMenu();
  selectModel('banana', { immediate: true });

  // 13. Main animation loop
  const tipWorldPos = new THREE.Vector3();
  let prevTimeMs = performance.now();

  const lerpLight = (lightObj, target, alpha) => {
    lightObj.color.lerp(target.color, alpha);
    lightObj.intensity += (target.intensity - lightObj.intensity) * alpha;
  };

  function animate(nowMs) {
    requestAnimationFrame(animate);

    const dt = Math.min((nowMs - prevTimeMs) / 1000, 0.05);
    prevTimeMs = nowMs;

    backdrop.update(dt);
    const lightAlpha = Math.min(6 * dt, 1);
    lerpLight(ambientLight, lightTargets.ambient, lightAlpha);
    lerpLight(keyRimLight, lightTargets.keyRim, lightAlpha);
    lerpLight(coolRimLight, lightTargets.coolRim, lightAlpha);
    lerpLight(warmBackLight, lightTargets.warmBack, lightAlpha);
    lerpLight(frontFillLight, lightTargets.frontFill, lightAlpha);

    const instantSpeed = framePointerDelta / Math.max(dt, 0.001) / 20000;
    framePointerDelta = 0;
    smoothedSpeed += (instantSpeed - smoothedSpeed) * Math.min(1.4 * dt, 1);

    const shakeThreshold = isTouchDevice ? 0.18 : 0.26;
    const releaseThreshold = 0.85 * shakeThreshold;

    if (smoothedSpeed > shakeThreshold && droplets.canTrigger(nowMs)) {
      shakeArmed = true;
    }

    if (activeActor) {
      activeActor.update(dt);

      if (shakeArmed && smoothedSpeed < releaseThreshold) {
        shakeArmed = false;
        activeActor.getSplashAnchor(tipWorldPos);
        droplets.trigger(tipWorldPos, camera, nowMs);
      }
    }

    droplets.update(nowMs);
    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
}

init();
