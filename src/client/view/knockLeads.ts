import type { SimEvent } from '../../sim/events.ts';
import type { Ground } from '../../sim/ground.ts';
import { SNAPSHOT_TICKS } from '../../net/protocol.ts';
import { getKnockPart } from '../../sim/knocks.ts';
import type { Vec2 } from '../../sim/world.ts';
import type { ActorsById } from './actorsById.ts';

/** Ticks that a knock waits for its other half: longer than any lag that one can play with. */
const WAITS = 40;
/** Ticks after which about a third is left of what the two halves of a knock differ by. */
const FORGETS = 7;

/** The part of its way that a knock of the server has come: it moves in its tick already, and in the picture on the way there. */
export const getRealKnockPart = (sinceTick: number): number =>
    sinceTick >= 0
        ? getKnockPart(sinceTick + 1)
        : getKnockPart(1) * Math.max(0, 1 + sinceTick / SNAPSHOT_TICKS);

/** One of the two halves of a knock: how far it goes, and since when. */
interface Way {
    by: Vec2;
    at: number;
}
/** A knock as we show it, and as the server has them move. Either may come first. */
interface Pair {
    shown?: Way;
    real?: Way;
}

/**
 * How far from where the server has them someone is shown who was knocked by a hit. We show our own hits at once, and the
 * server's knock comes into the picture later, with any lag. Both go the same way at the same pace, so the difference is
 * all that the picture adds, and nothing is left of it once both are through. A knock that is there before its hit is
 * shown is held back in the same way.
 */
export function createKnockLeads(findStop: Ground['findStop']) {
    const all = new Map<number, { pairs: Pair[]; rest: Vec2; updatedAt: number }>();
    const add = (half: keyof Pair, event: SimEvent, at: number, actors: ActorsById) => {
        if (event.type !== 'hit' || !event.attack || event.cause) return;
        const { target, knock = { x: 0, y: 0 } } = event;
        const { x, y } = actors.get(target)?.position ?? { x: 0, y: 0 };
        // Not into a wall, where the server stops them.
        const end = findStop({ x, y }, { x: x + knock.x, y: y + knock.y });
        const one = all.get(target) ?? { pairs: [], rest: { x: 0, y: 0 }, updatedAt: at };
        const way = { by: { x: end.x - x, y: end.y - y }, at };
        const open = one.pairs.find((pair) => !pair[half]);
        if (open) open[half] = way;
        else one.pairs.push({ [half]: way });
        all.set(target, one);
    };
    const getEnd = ({ shown, real }: Pair, time: number): 'going' | 'over' => {
        const isThrough =
            (!shown || getKnockPart(time - shown.at) >= 1) &&
            (!real || getRealKnockPart(time - real.at) >= 1);
        const since = Math.max(shown?.at ?? 0, real?.at ?? 0);
        return isThrough && ((shown && real) || time - since > WAITS) ? 'over' : 'going';
    };
    return {
        /** Its hit is shown from now on. */
        show: (event: SimEvent, time: number, actors: ActorsById): void =>
            add('shown', event, time, actors),
        /** The server had them begin to move in this tick, which the picture has now come to. */
        arrive: (event: SimEvent, tick: number, actors: ActorsById): void =>
            add('real', event, tick, actors),

        /** Call once per frame for everyone. Undefined for whoever is shown where the server has them. */
        update(id: number, time: number): Vec2 | undefined {
            const one = all.get(id);
            if (!one) return undefined;
            const left = Math.exp(-Math.max(0, time - one.updatedAt) / FORGETS);
            const rest = { x: one.rest.x * left, y: one.rest.y * left };
            const sum = { ...rest };
            const pairs = one.pairs.filter((pair) => {
                const ahead = { x: 0, y: 0 };
                for (const [way, getPart, sign] of [
                    [pair.shown, getKnockPart, 1],
                    [pair.real, getRealKnockPart, -1],
                ] as const) {
                    if (!way) continue;
                    const part = getPart(time - way.at) * sign;
                    ahead.x += way.by.x * part;
                    ahead.y += way.by.y * part;
                }
                sum.x += ahead.x;
                sum.y += ahead.y;
                if (getEnd(pair, time) === 'going') return true;
                rest.x += ahead.x;
                rest.y += ahead.y;
                return false;
            });
            if (pairs.length === 0 && Math.hypot(rest.x, rest.y) < 0.002) all.delete(id);
            else all.set(id, { pairs, rest, updatedAt: time });
            return sum;
        },

        forgetMissing(actors: ActorsById): void {
            for (const id of all.keys()) if (!actors.has(id)) all.delete(id);
        },
    };
}
