import * as THREE from 'three';

/**
 * Fullscreen clip-space radial gradient shader backdrop with smooth theme cross-fading.
 */
export function createBackdrop() {
  const geometry = new THREE.PlaneGeometry(2, 2);

  const targetCenter = new THREE.Color('#eb9800');
  const targetMid = new THREE.Color('#6b3800');
  const targetEdge = new THREE.Color('#1c0d00');

  const uniforms = {
    uAspect: { value: window.innerWidth / window.innerHeight },
    uIsPortrait: { value: window.innerHeight / window.innerWidth >= 1.5 ? 1.0 : 0.0 },
    uColorCenter: { value: targetCenter.clone() },
    uColorMid: { value: targetMid.clone() },
    uColorEdge: { value: targetEdge.clone() },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;

      uniform float uAspect;
      uniform float uIsPortrait;
      uniform vec3 uColorCenter;
      uniform vec3 uColorMid;
      uniform vec3 uColorEdge;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec2 centered = vUv - vec2(0.5);
        float scale = mix(1.18, 0.85, uIsPortrait);

        if (uAspect >= 1.0) {
          centered.x *= uAspect;
        } else {
          centered.y /= uAspect;
        }

        float dist = length(centered) * scale;
        float f = 1.0 - pow(1.0 - clamp(dist, 0.0, 1.0), 2.0);

        vec3 col = mix(uColorCenter, uColorMid, smoothstep(0.0, 0.65, f));
        col = mix(col, uColorEdge, smoothstep(0.42, 1.0, f));

        float cornerDepth = smoothstep(0.75, 1.55, length(centered) * 1.15);
        col *= mix(1.0, 0.62, cornerDepth);

        col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;

  return {
    mesh,
    setTheme(centerHex, midHex, edgeHex, immediate = false) {
      targetCenter.set(centerHex);
      targetMid.set(midHex);
      targetEdge.set(edgeHex);
      if (immediate) {
        uniforms.uColorCenter.value.copy(targetCenter);
        uniforms.uColorMid.value.copy(targetMid);
        uniforms.uColorEdge.value.copy(targetEdge);
      }
    },
    update(dt) {
      const alpha = Math.min(6 * dt, 1);
      uniforms.uColorCenter.value.lerp(targetCenter, alpha);
      uniforms.uColorMid.value.lerp(targetMid, alpha);
      uniforms.uColorEdge.value.lerp(targetEdge, alpha);
    },
    resize(width, height) {
      uniforms.uAspect.value = width / Math.max(height, 1);
      uniforms.uIsPortrait.value = height / Math.max(width, 1) >= 1.5 ? 1.0 : 0.0;
    },
  };
}
