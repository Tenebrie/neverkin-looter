import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getSkillDef } from '../../sim/content.ts';
import type { Surface } from '../../sim/surfaces.ts';
import type { Actor } from '../../sim/world.ts';
import type { CueName } from './cues.ts';

/** How far someone runs from one footfall to the next, in world units, where nobody sees their feet. */
const STRIDES = { step: 2.1, hoof: 0.9 };
type Feet = keyof typeof STRIDES;

const CUES_BY_SURFACE = {
    step: { wood: 'stepWood', metal: 'stepMetal', stone: 'stepStone' },
    hoof: { wood: 'hoofWood', metal: 'hoofMetal', stone: 'hoofStone' },
} as const satisfies Record<Feet, Record<Surface, CueName>>;

export const getFootfallCue = (feet: Feet, surface: Surface) => CUES_BY_SURFACE[feet][surface];

/**
 * How much quieter a foot comes down when someone steps on the spot, in dB, and from which speed on it isn't. That is their speed
 * over about so many seconds, as the short step into a blow is fast but goes nowhere.
 */
const SOFTER = { most: 16, until: 4, over: 0.3 };
/** Slower than this isn't walking, such as when a prediction is corrected. In units per second. */
const SLOWEST = 1;
/** Further than this at once is a teleport, and a longer time a break. */
const MOST = { distance: 3, seconds: 0.25 };

interface Walk {
    x: number;
    y: number;
    time: number;
    /** How fast they have been lately, in units per second, see `SOFTER`. */
    pace: number;
    /** Since the last footfall. Not used while their feet are seen. */
    distance: number;
    /** Which of their feet were on the ground, if those are seen. */
    feetDown: readonly boolean[];
}

/**
 * The footfalls of players: one for each foot that is seen to come down, or by how far they get if the picture
 * shows no feet. Those of monsters would be too many.
 */
export function createFootfalls(content: Content) {
    const walks = new Map<number, Walk>();

    const getFeet = (actor: Actor): Feet => {
        const { body } = getActorDef(content, actor);
        // Whoever can wear something on hooves has some.
        return body?.slots.some(({ takes }) => takes === 'hooves') ? 'hoof' : 'step';
    };

    /** Whether their feet carry them, rather than a leap or a roll. */
    const isWalking = ({ health, action }: Actor) =>
        health > 0 && !(action && getSkillDef(content, action.skill).dodges !== undefined);

    return {
        /**
         * Call once per frame for everyone who may walk. `time` is in ticks, and `softer` how much quieter than
         * at a run a foot comes down, in dB.
         */
        update(
            actor: Actor,
            time: number,
            feetDown: readonly boolean[] | undefined,
            onFootfall: (feet: Feet, softer: number) => void,
        ): void {
            const { x, y } = actor.position;
            const walk = walks.get(actor.id);
            if (!walk) {
                walks.set(actor.id, {
                    ...{ x, y, time, pace: 0, distance: 0 },
                    feetDown: [...(feetDown ?? [])],
                });
                return;
            }
            const seconds = (time - walk.time) / TICK_RATE;
            // Paused, or waiting for time to catch up.
            if (seconds <= 0) return;
            const distance = Math.hypot(x - walk.x, y - walk.y);
            walk.x = x;
            walk.y = y;
            walk.time = time;
            const before = walk.feetDown;
            walk.feetDown = [...(feetDown ?? [])];
            const isBreak = seconds > MOST.seconds || distance > MOST.distance;
            const speed = distance / seconds;
            const isCarried = isBreak || !isWalking(actor);
            const feet = getFeet(actor);
            const lately = isBreak ? 0 : speed;
            walk.pace += (lately - walk.pace) * (1 - Math.exp(-seconds / SOFTER.over));
            const softer = SOFTER.most * Math.max(0, 1 - walk.pace / SOFTER.until);
            if (feetDown) {
                walk.distance = 0;
                if (isCarried) return;
                for (const [index, isDown] of feetDown.entries())
                    if (isDown && before[index] === false) onFootfall(feet, softer);
                return;
            }
            if (isCarried || speed < SLOWEST) {
                walk.distance = 0;
                return;
            }
            // The first step comes soon after setting off.
            if (walk.distance === 0) walk.distance = STRIDES[feet] / 2;
            walk.distance += distance;
            if (walk.distance < STRIDES[feet]) return;
            // Never quite 0, which stands for someone who stood still.
            walk.distance = Math.max(1e-6, walk.distance - STRIDES[feet]);
            onFootfall(feet, softer);
        },
    };
}
