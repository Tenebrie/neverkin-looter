import type { Move } from '../src/sim/vfx.ts';
import { ALL_MOVES } from '../src/sim/vfx.ts';
import type { Act, Script } from './motionRecorder.ts';

// What `npm run moves:measure` can have a body do: every move, and the ways of getting around that players have.

/** As fast as most skills let players go, and as slow as nobody hurries, in metres a second. */
const JOG = 3.5;
const WALK = 1.6;
const AWAY = Math.PI;
const ASIDE = Math.PI / 2;

const STANDING: Act = { speed: 0, way: 0, facing: 0 };
const steady = (speed: number, way = 0, facing = 0): Omit<Script, 'lasts'> => ({
    ...{ from: 0, to: 1.2, settles: 1.5 },
    act: () => ({ speed, way, facing }),
});

/** Those that are no moves. `run` is as fast as the body goes in the game. */
export const GAITS = {
    stand: () => steady(0),
    walk: () => steady(WALK),
    jog: () => steady(JOG),
    run: (speed: number) => steady(speed),
    backwards: () => steady(JOG, AWAY),
    aside: () => steady(JOG, ASIDE),
    /** Around by half a circle, back and forth. */
    turn: () => ({
        ...{ from: 0, to: 1.6, settles: 1 },
        act: (time) => ({ ...STANDING, facing: Math.floor(time / 0.8) % 2 ? 0 : 2.6 }),
    }),
    /** In a circle, as fast as someone runs. */
    circle: (speed: number) => ({
        ...{ from: 0, to: 2, settles: 1 },
        act: (time) => ({ speed, way: time * 2.5, facing: time * 2.5 }),
    }),
    start: (speed: number) => ({
        ...{ from: -0.1, to: 0.8, settles: 1.5 },
        act: (time) => ({ ...STANDING, speed: time < 0 ? 0 : speed }),
    }),
    /** Stops at 0. */
    stop: (speed: number) => ({
        ...{ from: -0.3, to: 1.2, settles: 1.5 },
        act: (time) => ({ ...STANDING, speed: time < 0 ? speed : 0 }),
    }),
    /** Every way there is, while looking at the same enemy. */
    fight: () => ({
        ...{ from: 0, to: 3.2, settles: 0.5 },
        act: (time) => ({ speed: JOG, way: Math.floor(time / 0.4) * 2.3, facing: 0 }),
    }),
} as const satisfies Record<string, (speed: number) => Omit<Script, 'lasts'>>;
export type Gait = keyof typeof GAITS;

const isGait = (name: string): name is Gait => Object.hasOwn(GAITS, name);
const isMove = (name: string): name is Move => (ALL_MOVES as readonly string[]).includes(name);

/** `goes` is how fast the body goes in the game, and `lasts` how long the two parts of a move take. */
export function getScript(
    name: string,
    goes: number,
    lasts: { windup: number; recovery: number },
): Script {
    if (isGait(name)) return { lasts, ...GAITS[name](goes) };
    if (!isMove(name))
        throw new Error(
            `There is no ${name}, only ${[...Object.keys(GAITS), ...ALL_MOVES].join(', ')}`,
        );
    const { windup, recovery } = lasts;
    return {
        ...{ from: -windup - 0.05, to: recovery + 0.6, settles: 1.2, lasts },
        act(time) {
            const progress = time / (time < 0 ? windup : recovery);
            const isDoing = progress >= -1 && progress < 1;
            return { ...STANDING, ...(isDoing && { move: { name, progress } }) };
        },
    };
}
