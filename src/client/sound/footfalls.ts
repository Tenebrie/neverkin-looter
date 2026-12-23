import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getSkillDef } from '../../sim/content.ts';
import type { Actor } from '../../sim/world.ts';
import type { CueName } from './cues.ts';

/** How far someone runs from one footfall to the next, in world units. A hoof's file has two beats. */
const STRIDES = { step: 2.1, hoof: 2.7 } as const satisfies Partial<Record<CueName, number>>;
/** Slower than this isn't walking, such as when a prediction is corrected. In units per second. */
const SLOWEST = 1;
/** Further than this at once is a teleport, and a longer time a break. */
const MOST = { distance: 3, seconds: 0.25 };

interface Walk {
    x: number;
    y: number;
    time: number;
    /** Since the last footfall. */
    distance: number;
}

/** The footfalls of players, from how far they are seen to move. Those of monsters would be too many. */
export function createFootfalls(content: Content) {
    const walks = new Map<number, Walk>();

    const getCue = (actor: Actor): keyof typeof STRIDES => {
        const { body } = getActorDef(content, actor);
        // Whoever can wear something on hooves has some.
        return body?.slots.some(({ takes }) => takes === 'hooves') ? 'hoof' : 'step';
    };

    /** Whether their feet carry them, rather than a leap or a roll. */
    const isWalking = ({ health, action }: Actor) =>
        health > 0 && !(action && getSkillDef(content, action.skill).evades !== undefined);

    return {
        /** Call once per frame for everyone who may walk. `time` is in ticks. */
        update(
            actor: Actor,
            time: number,
            onFootfall: (cue: keyof typeof STRIDES, actor: Actor) => void,
        ): void {
            const { x, y } = actor.position;
            const walk = walks.get(actor.id);
            if (!walk) {
                walks.set(actor.id, { x, y, time, distance: 0 });
                return;
            }
            const seconds = (time - walk.time) / TICK_RATE;
            // Paused, or waiting for time to catch up.
            if (seconds <= 0) return;
            const distance = Math.hypot(x - walk.x, y - walk.y);
            walk.x = x;
            walk.y = y;
            walk.time = time;
            const isBreak = seconds > MOST.seconds || distance > MOST.distance;
            if (isBreak || distance / seconds < SLOWEST || !isWalking(actor)) {
                walk.distance = 0;
                return;
            }
            const cue = getCue(actor);
            // The first step comes soon after setting off.
            if (walk.distance === 0) walk.distance = STRIDES[cue] / 2;
            walk.distance += distance;
            if (walk.distance < STRIDES[cue]) return;
            // Never quite 0, which stands for someone who stood still.
            walk.distance = Math.max(1e-6, walk.distance - STRIDES[cue]);
            onFootfall(cue, actor);
        },
    };
}
