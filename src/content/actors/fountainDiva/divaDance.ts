import type { Think, Vec2 } from '../../../sim/api.ts';
import { BEAT, BEATS_IN_BAR, chase, TICKS_PER_BEAT } from '../../../sim/api.ts';
import { getHome } from './divaStage.ts';

/** Where each bar of her dance ends, in metres from the middle of the stage. She never gets far from it. */
const STEPS: readonly Vec2[] = [
    { x: 0, y: 4.5 },
    { x: 5, y: 3 },
    { x: 1.5, y: 6.5 },
    { x: -1.5, y: 2 },
    { x: -5.5, y: 4 },
    { x: -1, y: 7 },
];
/** Within this many metres, she is there. */
const NEAR = 0.15;

/** Sings to whoever is closest, and stays where she is until the encore. Then she glides from step to step, one to a bar. */
export const performShow: Think = (world, content, actor, ...others) => {
    const wish = chase(world, content, actor, ...others);
    if (!wish) return undefined;
    if (!('divaEncore' in actor.buffs)) return { ...wish, move: { x: 0, y: 0 } };
    const bar = TICKS_PER_BEAT * BEATS_IN_BAR;
    const step = STEPS[Math.floor(world.tick / bar) % STEPS.length] ?? { x: 0, y: 0 };
    const home = getHome(actor);
    const [x, y] = [home.x + step.x - actor.position.x, home.y + step.y - actor.position.y];
    const away = Math.hypot(x, y);
    // As fast as it takes to get there on the last beat.
    const left = Math.max(BEAT, (bar - (world.tick % bar)) / 60);
    const pace = Math.min(1, away / left / 2.6 + 0.15);
    const move = away < NEAR ? { x: 0, y: 0 } : { x: (x / away) * pace, y: (y / away) * pace };
    return { ...wish, move };
};
