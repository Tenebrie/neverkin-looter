import type { BuffName } from './names.ts';
import type { Attack, Combat } from './combat.ts';
import type { Content } from './content.ts';
import type { Team } from './content.ts';
import { getActorDef } from './content.ts';
import { getRadius } from './actorStats.ts';
import type { Ground } from './ground.ts';
import type { Actor, Vec2, World } from './world.ts';

// What others take of a hit on someone. It sets off nothing: it is shared no further, builds nothing up, knocks nobody, and no
// item hears of it as of a hit. It still counts as that of whoever dealt it, also if it kills.

/** Gives someone a part of a hit on someone else. `from` is whoever that is, if clients should show where it came from. */
export const passOn = (
    combat: Combat,
    { source, types }: Pick<Attack, 'source' | 'types'>,
    target: Actor,
    amount: number,
    how: Pick<Attack, 'defended' | 'from'> = {},
) =>
    combat.attack(
        { source, target, amount, ...(types && { types }), cause: 'shared', quiet: true, ...how },
        () => {},
    );

/** A hit on someone who shares what they take, before anything took from it. */
interface Struck {
    on: number;
    team: Team;
    at: Vec2;
    /** The buffs that they had then by which they share it. */
    by: readonly BuffName[];
    amount: number;
    types: Attack['types'];
}

/** What became of one attack, which hurts nobody more than once. */
interface Shared {
    source: number;
    /** Whoever it hit itself. */
    hit: Set<number>;
    /** The hardest hit that each of the others has taken part in, and what that took from them. */
    taken: Map<number, { amount: number; lost: number }>;
    /** Its hits of this tick that are still to be shared. */
    struck: Struck[];
}

/** A hit as it landed, with what `Attack` doesn't know of it. */
export interface Landing {
    /** With all that whoever dealt it adds to it, and before any defence of the target. */
    whole: number;
    /** The buffs that the target had as it was hit, as whoever dies has none. */
    had: Actor['buffs'];
}

/** Which buffs share hits, once for each content. */
const sharing = new WeakMap<object, readonly BuffName[]>();
function listSharing({ buffs = {} }: Content): readonly BuffName[] {
    const known = sharing.get(buffs);
    if (known) return known;
    const names = Object.keys(buffs).filter((name) => buffs[name]?.sharesHits);
    sharing.set(buffs, names);
    return names;
}

/**
 * Lets everyone with the same buff take what any of them takes, see `BuffDef.sharesHits`. All that one use of a skill does is one
 * attack, however many shots it has. Whoever it hits itself shares in none of it, and everyone else in the hardest of its hits,
 * once. So this waits for the end of a tick, when it is known whom it hit.
 */
export function createSharedHits(
    content: Content,
    world: World,
    combat: () => Combat,
    groundOf: (world: World) => Ground,
) {
    const names = listSharing(content);
    const bySwing = new WeakMap<object, Shared>();
    /** Of what no swing holds together, such as lightning that jumps: all of a kind that someone does in a tick. */
    let others = new Map<string, Shared>();
    /** Those with hits that are still to be shared. */
    let waiting = new Set<Shared>();

    const create = (source: number): Shared => ({
        ...{ source, hit: new Set(), taken: new Map(), struck: [] },
    });
    const find = ({ swing, source, cause }: Attack): Shared => {
        const key = `${source} ${cause ?? 'skill'}`;
        const known = swing ? bySwing.get(swing) : others.get(key);
        if (known) return known;
        const shared = create(source);
        if (swing) bySwing.set(swing, shared);
        else others.set(key, shared);
        return shared;
    };

    /** Around a corner is close enough, but not behind a wall that it is a long way around. */
    const isNear = (target: Actor, at: Vec2, within: number): boolean => {
        const [x, y] = [target.position.x - at.x, target.position.y - at.y];
        if (x * x + y * y > within * within) return false;
        const ground = groundOf(world);
        const radius = getRadius(content, target);
        if (ground.sees(at, target.position, radius)) return true;
        // Where ways don't go by walls, they say that nothing is in between.
        const way = ground.route(target.position, at, radius);
        return way !== undefined && !way.direct && way.distance <= within;
    };

    /** The hardest of these hits that gets to someone. */
    const findHardest = (target: Actor, struck: readonly Struck[]): Struck | undefined => {
        let hardest: Struck | undefined;
        for (const one of struck) {
            if (hardest && one.amount <= hardest.amount) continue;
            const isShared = one.by.some((name) => {
                const within = content.buffs?.[name]?.sharesHits?.within ?? 0;
                return name in target.buffs && isNear(target, one.at, within);
            });
            if (isShared) hardest = one;
        }
        return hardest;
    };

    const share = (shared: Shared): void => {
        const { struck, hit, taken, source } = shared;
        shared.struck = [];
        for (const target of world.actors.slice()) {
            if (target.health <= 0 || hit.has(target.id)) continue;
            const { team } = getActorDef(content, target);
            const hardest = findHardest(
                target,
                struck.filter((one) => one.team === team),
            );
            const before = taken.get(target.id) ?? { amount: 0, lost: 0 };
            if (!hardest || hardest.amount <= before.amount) continue;
            // Only what it is harder than one that they had a part in already.
            const result = passOn(
                combat(),
                { source, ...(hardest.types && { types: hardest.types }) },
                target,
                hardest.amount - before.amount,
                { from: hardest.on },
            );
            const lost = before.lost + (result?.amount ?? 0);
            taken.set(target.id, { amount: hardest.amount, lost });
        }
    };

    return {
        /** A hit landed. */
        note(attack: Attack, { whole, had }: Landing): void {
            if (names.length === 0 || attack.cause === 'shared') return;
            const shared = find(attack);
            const { id, position } = attack.target;
            shared.hit.add(id);
            const by = names.filter((name) => name in had);
            if (by.length === 0 || whole <= 0) return;
            const { types } = attack;
            shared.struck.push({
                on: id,
                team: getActorDef(content, attack.target).team,
                at: { ...position },
                by,
                amount: whole,
                types,
            });
            waiting.add(shared);
        },

        /**
         * An attack is about to take this much from someone. Returns how much of that it has already taken from them by
         * hitting others, which it takes only once.
         */
        settle({ swing, target }: Attack, amount: number): number {
            const before = swing && bySwing.get(swing)?.taken.get(target.id);
            if (!before) return 0;
            const settled = Math.min(amount, before.lost);
            before.lost -= settled;
            return settled;
        },

        /** Call once per tick, after everyone's hits and before the dead are removed. */
        update(): void {
            const now = waiting;
            waiting = new Set();
            for (const shared of now) share(shared);
            if (others.size > 0) others = new Map();
        },
    };
}
