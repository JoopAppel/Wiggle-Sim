# Wiggle Sim

An interactive collection of tactile 3D WebGL wiggle & physics toys built with Three.js — originally inspired by [🍆.ws](https://xn--gi8h42h.ws/) by [Max van Leeuwen](https://maxvanleeuwen.com).

## Live Demo

**https://joopappel.github.io/Wiggle-Sim/**

## Included Toys

Use the round icon button at the top to switch between models:

- **🍌 Banana** — Procedural glossy 5-bone spring-wiggle banana with golden studio lighting.
- **💀 Skeleton** — Rigged Mixamo 3D skeleton with multi-limb spring inertia.
- **🐙 Octopus** — 107-bone rigged reef octopus grabbed by its head, with 27 flexible head/mantle/brow/cheek/belly bones and 10 bones per tentacle.
- **🧬 Anatomy** — 3-layer ghost trail figure (22-bone rigged Skin, crimson Muscles, and luminous Skeleton) that reveals its inner anatomy in motion and settles back into pure Skin at rest.
- **🥊 Punching Bag** — Ceiling-mounted 3D red leather heavy bag on linked chrome chains with live **Stiffness**, **Damping**, and **Weight** sliders.
- **🪱 Worm Bin** — Top-down 3D specimen tray with 48 stacked, glossy soft-body earthworms that rest still until your cursor parts and flubbers through them.
- **🐟 Water Game** — Nostalgic 90's handheld water toy with twin yellow push buttons (`Click` or `A`/`D`/`←`/`→`/`Space`) firing bubbly water jets to keep 9 flubbering tropical fish floating high in the tank.
- **🐦 Bird Flock** — Front-facing 1-2-3 V-formation of 6 animated low-poly birds whose rows trail, bank, pitch, and speed up their wingbeats as you steer them through the sky.
- **🍔 Hamburger** — 6-layer 3D cheeseburger (bottom bun, lettuce, seared patty with melted cheese, tomato, top lettuce, sesame bun) whose ingredients flubber vertically apart when moved or clicked and bounce cleanly back into place.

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
