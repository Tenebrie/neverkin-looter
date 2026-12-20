import { content, looks } from '../content/index.ts';
import type { World } from '../sim/world.ts';
import { createWorld, spawnActor, step } from '../sim/world.ts';
import { createInput } from './input.ts';
import { createFlatRenderer } from './render/flat.ts';
import { createThreeRenderer } from './render/three.ts';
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
const world = createWorld();
const player = spawnActor(world, 'player', { x: 0, y: 0 });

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
  step(world, content, new Map([[player.id, { move: input.move(), aim }]]));
  previous = current;
  current = toViews(world.actors);
});

let lastTime = performance.now();
function frame(time: number) {
  const amount = advance(Math.max(0, time - lastTime) / 1000);
  lastTime = time;
  const actors = interpolate(previous, current, amount);
  focus = actors.find(({ id }) => id === player.id)?.position ?? focus;
  renderer.render({ focus, actors });
  document.body.dataset.ready = 'true';
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) window.game = { world, playerId: player.id };
