import { content } from '../content/index.ts';
import { looks } from '../content/looks.ts';
import type { World } from '../sim/world.ts';
import { createWorld, spawnActor, step } from '../sim/world.ts';
import { createInput } from './input.ts';
import { createPause } from './pause.ts';
import { createFlatRenderer } from './render/flat.ts';
import { createThreeRenderer } from './render/three.ts';
import { createScene } from './scene.ts';
import { createFixedStep, interpolate, toViews } from './timing.ts';

declare global {
  interface Window {
    /** Lets tests and the console inspect the running game. Development only. */
    game?: { world: World; playerId: number };
  }
}

const useFlat = new URLSearchParams(window.location.search).get('renderer') === 'flat';
const createRenderer = useFlat ? createFlatRenderer : createThreeRenderer;
const renderer = await createRenderer(document.body, { content, looks });

const input = createInput();
const isPaused = createPause(document.body, () => input.forgetClick());
const scene = createScene(content, looks);
const world = createWorld(Date.now());
const player = spawnActor(world, content, 'player', { x: 0, y: 0 });

let previous = toViews(world.actors);
let current = previous;
let focus = { ...player.position };

const advance = createFixedStep(() => {
  // The camera trails the simulation by a fraction of a tick. Aiming relative to the camera's
  // focus keeps that from making the player's facing jitter.
  const ground = renderer.screenToGround(input.pointer());
  const aim = {
    x: player.position.x + ground.x - focus.x,
    y: player.position.y + ground.y - focus.y,
  };
  const skill = input.skill();
  const wanted = { move: input.move(), aim, ...(skill !== undefined && { skill }) };
  scene.record(step(world, content, new Map([[player.id, wanted]])), world.tick);
  previous = current;
  current = toViews(world.actors);
});

/** The picture is frozen while paused, so redraw just often enough to recover from a resize. */
const PAUSED_REDRAW_MS = 1000;

let lastTime = performance.now();
let lastDraw = -Infinity;
function frame(time: number) {
  const paused = isPaused();
  const amount = advance(paused ? 0 : Math.max(0, time - lastTime) / 1000);
  lastTime = time;
  if (!paused || time - lastDraw >= PAUSED_REDRAW_MS) {
    lastDraw = time;
    const actors = interpolate(previous, current, amount);
    focus = actors.find(({ id }) => id === player.id)?.position ?? focus;
    renderer.render(scene.view(world, actors, focus, world.tick + amount));
    document.body.dataset.ready = 'true';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) window.game = { world, playerId: player.id };
