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
- **WASD movement, mouse aim.** Keys go by physical position. Input carries the aimed ground
  point, not just an angle, so skills can target the ground.
- **Engine and content are separate.** The simulation never imports content; it is passed in.
  Definitions may contain code. Anything that changes during play is plain data in `World`, so it
  can be saved and sent.
- **Prefer data, then reusable effects, then custom code** when defining content. Data can be
  compared, simulated in bulk and turned into tooltips.
- **The renderer is swappable.** A second, flat renderer runs the same browser tests to keep the
  interface honest.
- **60 ticks per second, with drawing interpolated between ticks.** Smooth on fast displays, at
  the cost of up to one tick (17 ms) of delay.
- **Mobs and players share one skill system.** A skill is a wind-up, an effect and a recovery.
  The user can't turn during the wind-up, so attacks can be sidestepped. Keep it small until more
  skills exist.
- **Players and monsters pass through each other.** Precise body-blocking feels bad with lag.
  Monsters only push each other apart.
- **The simulation reports events** such as hits and deaths. Visuals and sound react to them.
- **Attrition combat.** Players take steady damage rather than one-shots. Every build has some
  sustain; groups can specialise into active tank and support roles.

## MVP

One room, two connected players, single-colour shapes. Left click is a basic attack, right click
an area slash. Mobs spawn, approach and attack with skills, not contact damage. Hit flashes,
wind-ups, health bars, death and respawn. No loot, stat modifiers or art.
