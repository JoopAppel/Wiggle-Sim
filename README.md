# 🍌 Banana Edition

An interactive 3D WebGL banana with spring-bone wiggle physics, golden studio lighting, and a shake-to-splash easter egg — inspired by [🍆.ws](https://xn--gi8h42h.ws/) by [Max van Leeuwen](https://maxvanleeuwen.com).

## Live Demo

Once GitHub Pages is deployed: **https://joopappel.github.io/banana-ws/**

## Features

- **Procedural 3D Banana (`Three.js`)**: Glossy 5-ridged Cavendish banana mesh with procedural PBR textures (albedo, roughness, bump) and a 5-bone skeletal rig.
- **Spring-Bone Wiggle Physics**: Tracks your mouse or finger smoothly across a virtual plane with bouncy, unconditionally stable spring-bone inertia.
- **Shake-to-Splash Easter Egg (`💦`)**: Shake your cursor (or finger) rapidly and pause to burst 3 glossy blue 3D droplets from the banana's tip.
- **Studio Backdrop & Lighting**: Aspect-aware golden radial shader backdrop with procedural HDR studio environment reflections and colored rim lights.
- **Model Switcher (`🍌` / `💀` / `🐙` / `🧬` / `🥊` / `🪱`)**: Click the small round button at the top to switch between the 3D banana, the rigged 3D skeleton (`skelet-rigged.zip`), the 107-bone rigged 3D octopus (`models/octopus-rigged.glb`), the 22-bone 3-layer Anatomy Ghost figure (`models/anatomy-layers.glb`), the ceiling-mounted 3D red leather punching bag (`🥊`) with live stiffness/damping/weight sliders, and the top-down 3D worm bin (`🪱`) where 48 stacked glossy earthworms stay calm until your cursor parts and flubbers through them.
- **Zero Build Step**: Pure ES modules with vendored Three.js (`r170`), `FBXLoader`, `GLTFLoader`, and `fflate`.

## Run Locally

Requires Node.js (or any static HTTP server):

```bash
node serve.mjs
```

Then open **http://localhost:4173** in your browser.

## Credits

- Original inspiration: [🍆.ws](https://xn--gi8h42h.ws/) by [Max van Leeuwen](https://maxvanleeuwen.com)
- Spring-bone physics inspired by [Wiggle for Three.js](https://wiggle.three.tools/)
- Built with [Three.js](https://threejs.org/)
