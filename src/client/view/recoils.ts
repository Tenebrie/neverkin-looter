import { isHeavy } from '../../sim/actorStats.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { AttackKind, Content } from '../../sim/content.ts';
import { getActorDef, isPlayer } from '../../sim/content.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import type { FeelName } from '../hitFeel.ts';
import { hitFeel } from '../hitFeel.ts';
import type { RecoilView } from '../render/renderer.ts';
import type { ActorsById } from './actorsById.ts';

/** How much of it is left for someone heavy. */
export const HEAVY_SHARE = { giveWay: 0.35, flinch: 0.5 };
/** Whether someone is too heavy to be knocked about like others. */
export const isSteadfast = (content: Content, actor: Actor): boolean =>
    isHeavy(content, actor) || getActorDef(content, actor).stamina !== undefined;

/** Many hits at once push no further than this many alone. */
const MOST = 1.6;
/** A push has all but gone after this many times the time that it takes to get furthest. */
const GONE_AFTER = 4.7;
/** Below this, nobody could see it. */
const LEAST = 0.001;

/** Something that is knocked away and drawn back without swinging past, worked out exactly for any length of a frame. */
interface Push {
    at: Vec2;
    speed: Vec2;
    /** How quickly it is drawn back, per second. */
    pull: number;
}

/** Pushes `toward` a direction, so that one alone gets `far` before it returns, within so many `seconds`. */
export function push(
    before: Push | undefined,
    toward: number,
    { far, seconds }: { far: number; seconds: number },
): Push {
    const pull = GONE_AFTER / seconds;
    const { at, speed } = before ?? { at: { x: 0, y: 0 }, speed: { x: 0, y: 0 } };
    const kick = far * pull * Math.E;
    const [x, y] = [speed.x + Math.cos(toward) * kick, speed.y + Math.sin(toward) * kick];
    // What is out already takes from how fast it may still get.
    const room = Math.max(0, MOST - Math.hypot(at.x, at.y) / Math.max(far, LEAST));
    const held = Math.min(1, (kick * room) / Math.max(LEAST, Math.hypot(x, y)));
    return { at, speed: { x: x * held, y: y * held }, pull };
}

/** The same a moment later. */
export function settle({ at, speed, pull }: Push, seconds: number): Push {
    const left = Math.exp(-pull * seconds);
    const drawn = (from: number, fast: number): [number, number] => {
        const rush = fast + pull * from;
        return [(from + rush * seconds) * left, (fast - pull * rush * seconds) * left];
    };
    const [[x, fastX], [y, fastY]] = [drawn(at.x, speed.x), drawn(at.y, speed.y)];
    return { at: { x, y }, speed: { x: fastX, y: fastY }, pull };
}

const isOver = ({ at, speed }: Push) =>
    Math.hypot(at.x, at.y) < LEAST && Math.hypot(speed.x, speed.y) < LEAST;

/**
 * How bodies give way to hits, away from whoever hit them, and come back. Only the picture knows of it: they stay where
 * they are, so prediction and everyone else are as before. Players stay put, as they have to see where they stand.
 */
export function createRecoils(content: Content) {
    const all = new Map<number, { give: Push; flinch: Push; updatedAt: number }>();
    return {
        hit(target: number, toward: number, kind: AttackKind, actors: ActorsById, time: number) {
            const actor = actors.get(target);
            if (!actor || isPlayer(content, actor)) return;
            const feel = hitFeel[kind];
            const isHard = isSteadfast(content, actor);
            const before = all.get(target);
            const pushBy = (part: 'giveWay' | 'flinch', takes: FeelName, was?: Push) =>
                push(was, toward, {
                    far: feel[part].value * (isHard ? HEAVY_SHARE[part] : 1),
                    seconds: feel[takes].value,
                });
            all.set(target, {
                give: pushBy('giveWay', 'returns', before?.give),
                flinch: pushBy('flinch', 'recovers', before?.flinch),
                updatedAt: before?.updatedAt ?? time,
            });
        },

        /** Call once per frame for everyone. Undefined for whoever stands as they are. */
        update(id: number, time: number): RecoilView | undefined {
            const one = all.get(id);
            if (!one) return undefined;
            const seconds = Math.max(0, time - one.updatedAt) / TICK_RATE;
            const [give, flinch] = [settle(one.give, seconds), settle(one.flinch, seconds)];
            if (isOver(give) && isOver(flinch)) {
                all.delete(id);
                return undefined;
            }
            all.set(id, { give, flinch, updatedAt: time });
            return { give: give.at, flinch: flinch.at };
        },

        forgetMissing(actors: ActorsById): void {
            for (const id of all.keys()) if (!actors.has(id)) all.delete(id);
        },
    };
}
export type Recoils = ReturnType<typeof createRecoils>;
