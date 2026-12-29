import * as THREE from '../vendor/three.module.min.js';
import { createStudioEnvMap } from './envMap.js';
import { createBackdrop } from './backdrop.js';
import { createRiggedBanana } from './bananaModel.js';
import { WiggleBone } from './wiggleBone.js';
import { createDropletSplash } from './droplets.js';

const DEG2RAD = Math.PI / 180;

function init() {
  // 1. Renderer matching original site's ACESFilmic tone mapping and smooth antialiasing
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

  // 2. Scene & procedural HDR studio reflections
  const scene = new THREE.Scene();
  scene.environment = createStudioEnvMap(renderer);

  // 3. Fullscreen radial gradient golden-amber backdrop
  const backdrop = createBackdrop();
  scene.add(backdrop.mesh);

  // 4. Camera matching 🍆.ws perspective & vantage point
  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.01,
    500
  );
  camera.position.set(0, 5, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);

  // 5. Sculptural studio rim lighting (rich saturated golden yellow + crisp silhouette rim pop)
  const ambientLight = new THREE.AmbientLight(0xfff1cc, 0.92);
  scene.add(ambientLight);

  // Crisp bright rim along top-right silhouette (echoes 🍆.ws's glossy top-right highlight)
  const keyRimLight = new THREE.DirectionalLight(0xfff3b0, 3.8);
  keyRimLight.position.set(2.2, 2.2, -1.6);
  scene.add(keyRimLight);

  // Stylized cool aqua-cyan back-left rim (echoes 🍆.ws's electric left shadow rim!)
  const coolRimLight = new THREE.DirectionalLight(0x1ff5ff, 2.9);
  coolRimLight.position.set(-2.2, 0.4, -2.0);
  scene.add(coolRimLight);

  // Deep golden-amber bottom-back rim so underside glows warm honey-gold
  const warmBackLight = new THREE.DirectionalLight(0xff9200, 2.8);
  warmBackLight.position.set(1.4, -1.6, -2.2);
  scene.add(warmBackLight);

  // Gentle front key so banana yellow stays deeply saturated without washing out
  const frontFillLight = new THREE.DirectionalLight(0xfff7dd, 0.72);
  frontFillLight.position.set(-0.6, 2.8, 5.5);
  scene.add(frontFillLight);

  // 6. Invisible 50x50 raycast plane sitting 10 units directly in front of the camera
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

  // 7. Create rigged 5-bone 3D Banana
  const banana = createRiggedBanana();
  const bananaGroup = new THREE.Group();
  bananaGroup.add(banana.mesh);
  scene.add(bananaGroup);

  const updateResponsiveScale = () => {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const baseScale = aspect < 0.72 ? 0.96 * (aspect / 0.72) : 0.96;
    bananaGroup.scale.setScalar(Math.max(0.55, baseScale));
  };
  updateResponsiveScale();

  const [rootBone, bone1, bone2, bone3, bone4] = banana.bones;

  // Compute root-bone world offset so the banana sits visually centered at planeCenter
  const restRootQuat = new THREE.Quaternion();
  const computeRootOrientation = (bone) => {
    bone.lookAt(camera.position);
    bone.rotateX(-20 * DEG2RAD);
  };

  rootBone.position.copy(planeCenter);
  computeRootOrientation(rootBone);
  restRootQuat.copy(rootBone.quaternion);

  // Offset from rootBone to banana's visual center in world space
  const centerWorldOffset = banana.visualCenterOffset
    .clone()
    .multiplyScalar(bananaGroup.scale.x)
    .applyQuaternion(restRootQuat);

  // Local position inside bananaGroup corresponding to a world position
  const worldToGroupLocal = (worldVec, out = new THREE.Vector3()) => {
    bananaGroup.updateMatrixWorld(true);
    return out.copy(worldVec).applyMatrix4(bananaGroup.matrixWorld.clone().invert());
  };

  // Start dead-center in the bright radial glow
  const initialWorldTarget = planeCenter.clone().sub(centerWorldOffset);
  const targetPos = worldToGroupLocal(initialWorldTarget);
  rootBone.position.copy(targetPos);
  computeRootOrientation(rootBone);
  bananaGroup.updateMatrixWorld(true);

  // 8. Spring-bone physics chain along Bone001 -> Bone004
  // Upper/mid bones are bouncy & juicy; lower/tip bones stay cohesive & snappy
  const wiggleBones = [
    new WiggleBone(bone1, { stiffness: 520, damping: 18, maxAngle: 0.85 }),
    new WiggleBone(bone2, { stiffness: 440, damping: 16, maxAngle: 0.85 }),
    new WiggleBone(bone3, { stiffness: 900, damping: 32, maxAngle: 0.7 }),
    new WiggleBone(bone4, { stiffness: 1450, damping: 56, maxAngle: 0.55 }),
  ];
  wiggleBones.forEach((wb) => wb.reset());

  // Subtle playful wiggle impulse right as the page appears
  wiggleBones[0].velocity.set(1.6, -0.8, 0.5);
  wiggleBones[1].velocity.set(2.4, -1.2, 0.8);

  // 9. Shake-to-Splash 3D Droplets (💦) Easter Egg
  const droplets = createDropletSplash();
  scene.add(droplets.group);

  // Pre-compile shaders with droplets briefly visible so first splash never stutters
  droplets.setPrecompileVisible(true);
  renderer.compile(scene, camera);
  droplets.setPrecompileVisible(false);

  // 10. Pointer tracking & shake velocity detection
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const hitPoint = new THREE.Vector3();
  const invGroupMat = new THREE.Matrix4();
  const grabOffsetWorld = centerWorldOffset.clone().multiplyScalar(0.68);

  let isTouchDevice = false;
  let lastPointerX = null;
  let lastPointerY = null;
  let framePointerDelta = 0;
  let smoothedSpeed = 0;
  let shakeArmed = false;

  const updateTargetFromClientXY = (clientX, clientY) => {
    pointerNdc.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNdc.y = -(clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(rayPlane, false);
    if (hits.length > 0) {
      hitPoint.copy(hits[0].point).sub(grabOffsetWorld);
      bananaGroup.updateMatrixWorld(true);
      invGroupMat.copy(bananaGroup.matrixWorld).invert();
      targetPos.copy(hitPoint).applyMatrix4(invGroupMat);
    }
  };

  const handlePointerMove = (e) => {
    if (e.pointerType === 'touch') {
      isTouchDevice = true;
    }

    if (lastPointerX !== null && lastPointerY !== null) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      // Ignore sudden huge teleports (e.g. cursor re-entering window from opposite side)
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
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      updateTargetFromClientXY(e.clientX, e.clientY);
    }
  };

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  renderer.domElement.addEventListener('pointerdown', handlePointerDown, { passive: false });

  // Prevent scroll / pinch bounce on desktop & mobile (matching 🍆.ws)
  window.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  window.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // 11. Hint (#more-info) and Credits Modal (#popup) lifecycle matching 🍆.ws
  const moreInfoEl = document.getElementById('more-info');
  const popupEl = document.getElementById('popup');

  const hidePopup = () => {
    if (popupEl) popupEl.classList.remove('show');
  };

  if (moreInfoEl && popupEl) {
    const autoFadeTimer = window.setTimeout(() => {
      moreInfoEl.style.opacity = '0';
      window.setTimeout(() => {
        moreInfoEl.remove();
      }, 4000);
    }, 2500);

    const openCredits = (e) => {
      e.stopPropagation();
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

  // 12. Resize handling
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    backdrop.resize(w, h);
    updateResponsiveScale();

    // Update grab offset to reflect any responsive scale change
    grabOffsetWorld
      .copy(banana.visualCenterOffset)
      .multiplyScalar(bananaGroup.scale.x * 0.68)
      .applyQuaternion(restRootQuat);
  });

  // 13. Main animation loop
  const tipWorldPos = new THREE.Vector3();

  let prevTimeMs = performance.now();

  function animate(nowMs) {
    requestAnimationFrame(animate);

    const dt = Math.min((nowMs - prevTimeMs) / 1000, 0.05);
    prevTimeMs = nowMs;

    // Track smoothed shake velocity
    const instantSpeed = framePointerDelta / Math.max(dt, 0.001) / 20000;
    framePointerDelta = 0;
    smoothedSpeed += (instantSpeed - smoothedSpeed) * Math.min(1.4 * dt, 1);

    const shakeThreshold = isTouchDevice ? 0.18 : 0.26;
    const releaseThreshold = 0.85 * shakeThreshold;

    if (smoothedSpeed > shakeThreshold && droplets.canTrigger(nowMs)) {
      shakeArmed = true;
    }

    // Smoothly track cursor with root bone
    const lerpAlpha = Math.min(20 * dt, 1);
    rootBone.position.lerp(targetPos, lerpAlpha);
    computeRootOrientation(rootBone);

    // Reset child bones to rest orientation before applying spring chain
    bone1.quaternion.identity();
    bone2.quaternion.identity();
    bone3.quaternion.identity();
    bone4.quaternion.identity();

    bananaGroup.updateMatrixWorld(true);
    for (let i = 0; i < wiggleBones.length; i++) {
      wiggleBones[i].update(dt);
    }

    // Trigger 3D splash droplets tightly beside the banana tip when vigorous shake eases off
    if (shakeArmed && smoothedSpeed < releaseThreshold) {
      shakeArmed = false;
      bananaGroup.updateMatrixWorld(true);
      bone4.getWorldPosition(tipWorldPos);
      droplets.trigger(tipWorldPos, camera, nowMs);
    }

    droplets.update(nowMs);

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
}

init();
