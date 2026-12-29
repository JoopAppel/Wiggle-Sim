import * as THREE from '../vendor/three.module.min.js';

/**
 * Generates a procedural HDR studio environment map via PMREMGenerator.
 * Creates crisp overhead softbox, warm golden key strip, and cool cyan accent rim
 * reflections matching the glossy stylized 3D emoji lighting of the original site.
 */
export function createStudioEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1b1003);

  // Helper to place luminous HDR studio light panels
  const addPanel = (w, h, pos, lookAt, r, g, b) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(r, g, b),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Overhead softbox (smooth top sheen)
  addPanel(14, 8, [0, 10, 4], [0, 0, 0], 3.2, 3.0, 2.5);

  // Upper-right bright key strip (glossy banana cheek highlight)
  addPanel(6, 12, [9, 4, 6], [0, 0, 0], 4.2, 3.7, 1.8);

  // Left cool-aqua rim strip (sculptural stylized edge pop)
  addPanel(5, 11, [-10, 2, -2], [0, 0, 0], 0.6, 3.0, 3.2);

  // Warm back-right rim strip
  addPanel(7, 10, [8, -1, -8], [0, 0, 0], 4.0, 2.4, 0.5);

  // Soft warm bottom bounce card (keeps shadows rich golden, never gray)
  addPanel(16, 16, [0, -10, 2], [0, 0, 0], 1.6, 0.95, 0.18);

  // Front fill reflector
  addPanel(8, 6, [0, 1, 12], [0, 0, 0], 1.4, 1.35, 1.15);

  const envRT = pmrem.fromScene(envScene, 0.04);
  const envTexture = envRT.texture;

  // Clean up temporary geometry/materials
  envScene.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose();
      obj.material.dispose();
    }
  });
  pmrem.dispose();

  return envTexture;
}
