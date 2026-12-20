# Decisions

Current decisions only. Replace an entry when it changes; git keeps the history.

- **TypeScript, Rsbuild, Three.js (WebGPU renderer).** Text-based and easy for agents to run and
  check. Rsbuild bundles in development, so several client tabs don't flood the browser's
  connection limit; Vite is only present as a Vitest dependency. TypeScript stays on 6.0 until
  `typescript-eslint` supports 7.
- **3D rendering, 2D gameplay.** Fixed angled camera, stylised shapes, emphasis on lighting.
- **Co-op for 1-4, with one player hosting.** The host runs the authoritative server; solo play is
  a local server with one client. Clients predict their own player and are trusted.
- **WebSockets first, behind an interface.** Simulated lag is on by default in development.
  WebRTC and Electron come later.
- **WASD movement, mouse aim.**
- **Mobs and players share one skill system.** Keep it small until more skills exist.
- **Attrition combat.** Players take steady damage rather than one-shots. Every build has some
  sustain; groups can specialise into active tank and support roles.

## MVP

One room, two connected players, single-colour shapes. Left click is a basic attack, right click
an area slash. Mobs spawn, approach and attack with skills, not contact damage. Hit flashes,
wind-ups, health bars, death and respawn. No loot, stat modifiers or art.
