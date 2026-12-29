import { TICK_RATE, toTicks } from '../../sim/config.ts';
import type { AttackKind, Content } from '../../sim/content.ts';
import type { Ground } from '../../sim/ground.ts';
import type { Vec2 } from '../../sim/world.ts';
import { hitFeel } from '../hitFeel.ts';
import type { ActorView } from '../render/renderer.ts';
import type { ActorsById } from './actorsById.ts';
import type { Holds } from './holds.ts';
import type { RecentHits } from './recentHits.ts';
import { HEAVY_SHARE, isSteadfast } from './recoils.ts';

/** How long a body stands there at most until it is known what struck it. */
const WAITS = toTicks(0.15);
/** How far out of its pose it is thrown. */
const FLINCH = 1.2;

/** What ended someone, which carries their body along. */
interface Blow {
    at: number;
    kind: AttackKind;
    /** Where it lands. Without a direction, as from poison, that is where it stood. */
    to: Vec2;
    flinch: Vec2;
}

interface Leftover {
    view: ActorView;
    since: number;
    isHard: boolean;
    blow: Blow | undefined;
    /** How far the blow has bent it, which it never gets up from. */
    fold?: Vec2 | undefined;
}

const NOBODY_HELD: Pick<Holds, 'release' | 'lastOf' | 'viewOf'> = {
    release: (_, time) => time,
    lastOf: () => undefined,
    viewOf: () => undefined,
};

/**
 * The bodies of whoever isn't there any more: thrown by what struck them last, and soon gone. The rules take the dead away
 * at once, and the news of what killed them comes a little later, so this goes by who was in the picture before, and a body
 * waits for its blow.
 */
export function createLeftovers(
    content: Content,
    hits: Pick<RecentHits, 'directionOf' | 'kindOf' | 'flashOf'>,
    findStop: Ground['findStop'] = (_, to) => to,
    /** What killed them may hold them for a moment before it throws them. */
    holds: Pick<Holds, 'release' | 'lastOf' | 'viewOf'> = NOBODY_HELD,
) {
    let before: { present: readonly ActorView[]; actors: ActorsById } | undefined;
    let last = 0;
    const leftovers = new Map<number, Leftover>();

    const findBlow = ({ view, since, isHard }: Leftover, time: number): Blow | undefined => {
        // With lag, the news of a death come when its hit has faded already.
        const last = holds.lastOf(view.id);
        const heading = hits.directionOf(view.id) ?? last?.heading;
        const { position } = view;
        const still = { at: time, kind: 'light', to: position, flinch: { x: 0, y: 0 } } as const;
        if (heading === undefined) return time - since >= WAITS ? still : undefined;
        const kind =
            hits.directionOf(view.id) === undefined
                ? (last?.kind ?? 'light')
                : hits.kindOf(view.id);
        const [x, y] = [Math.cos(heading), Math.sin(heading)];
        const far = hitFeel[kind].thrown.value * (isHard ? HEAVY_SHARE.giveWay : 1);
        const flinch = FLINCH * (isHard ? HEAVY_SHARE.flinch : 1);
        return {
            ...{ at: holds.release(view.id, time), kind },
            ...{ flinch: { x: x * flinch, y: y * flinch } },
            to: findStop(position, { x: position.x + x * far, y: position.y + y * far }),
        };
    };
    /** How much of it is gone, from 0 to 1. */
    const getPart = ({ blow }: Leftover, time: number) =>
        blow ? Math.max(0, time - blow.at) / (hitFeel[blow.kind].fades.value * TICK_RATE) : 0;

    return {
        /** Returns what is left of those who were in the last picture, or shortly before. */
        update(present: readonly ActorView[], time: number, actors: ActorsById): ActorView[] {
            const ids = new Set(present.map(({ id }) => id));
            // Nobody has died in a world that is new, or that nobody has looked at for long. Time may step back a little, as
            // the clock follows that of the server.
            const isSameWorld = Math.abs(time - last) < TICK_RATE && ids.size > 0;
            if (!isSameWorld) leftovers.clear();
            else if (before)
                for (const view of before.present) {
                    if (ids.has(view.id)) continue;
                    const actor = before.actors.get(view.id);
                    const isHard = actor !== undefined && isSteadfast(content, actor);
                    leftovers.set(view.id, { view, since: time, isHard, blow: undefined });
                }
            for (const [id, one] of leftovers) {
                one.blow ??= findBlow(one, time);
                if (ids.has(id) || getPart(one, time) >= 1) leftovers.delete(id);
            }
            [before, last] = [{ present, actors }, time];

            return [...leftovers.values()].map((one) => {
                const { view, blow } = one;
                const part = getPart(one, time);
                const { x, y } = view.position;
                const to = blow?.to ?? view.position;
                // Fast at first, and slower as it lands.
                const flown = 1 - (1 - part) ** 3;
                const held = holds.viewOf(view.id, time);
                const [folded, folds] = [one.fold ?? view.recoil?.fold, held?.fold];
                one.fold =
                    folds &&
                    Math.hypot(folds.x, folds.y) > Math.hypot(folded?.x ?? 0, folded?.y ?? 0)
                        ? folds
                        : folded;
                const body = { ...view };
                delete body.ridesOn;
                delete body.outline;
                delete body.ghost;
                return {
                    ...body,
                    position: { x: x + (to.x - x) * flown, y: y + (to.y - y) * flown },
                    ...(blow && {
                        recoil: {
                            give: view.recoil?.give ?? { x: 0, y: 0 },
                            flinch: {
                                x: blow.flinch.x * Math.min(1, flown * 2),
                                y: blow.flinch.y * Math.min(1, flown * 2),
                            },
                            ...(one.fold && { fold: one.fold }),
                            ...(held?.tremble && { tremble: held.tremble }),
                        },
                    }),
                    flash: hits.flashOf(view.id, time),
                    still: true,
                    gone: Math.max(0.001, part),
                };
            });
        },
    };
}
