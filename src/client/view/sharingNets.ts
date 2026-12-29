import { getRadius, getSize } from '../../sim/actorStats.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import type { Theme } from '../../sim/theme.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';

/** Those who share hits by the same buff, see `BuffDef.sharesHits`, as a net that shows it. */
export interface SharingNet {
    buff: string;
    theme: Theme;
    members: readonly Actor[];
    /** Which of them are joined, by their places in the list. There is only one way from one to another. */
    lines: readonly (readonly [number, number])[];
}

/** How fast a hit runs along a net, in metres per second, and the most seconds that it takes to anyone. */
const RUNS = 100;
const LONGEST = 0.15;

const measure = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** The shortest lines that join all of these, but none that is longer than `within`. */
export function joinAll(spots: readonly Vec2[], within: number): [number, number][] {
    const lines: [number, number][] = [];
    const isIn = spots.map(() => false);
    /** For each that isn't in it yet, who is closest that is, and how far away. */
    const nearest = spots.map(() => ({ to: -1, away: Infinity }));
    for (let round = 0; round < spots.length; round++) {
        let next = -1;
        for (let i = 0; i < spots.length; i++)
            if (!isIn[i] && (next < 0 || nearest[i]!.away < nearest[next]!.away)) next = i;
        const { to, away } = nearest[next]!;
        isIn[next] = true;
        // Otherwise it begins a net of its own.
        if (away <= within) lines.push([to, next]);
        for (let i = 0; i < spots.length; i++) {
            const far = isIn[i] ? Infinity : measure(spots[i]!, spots[next]!);
            if (far < nearest[i]!.away) nearest[i] = { to: next, away: far };
        }
    }
    return lines;
}

/** Every net among those who are there. */
export function findSharingNets(content: Content, actors: Iterable<Actor>): SharingNet[] {
    const groups = new Map<string, Actor[]>();
    for (const actor of actors) {
        if (actor.health <= 0) continue;
        for (const buff in actor.buffs) {
            if (!content.buffs?.[buff]?.sharesHits) continue;
            const key = `${buff} ${getActorDef(content, actor).team}`;
            const group = groups.get(key);
            if (group) group.push(actor);
            else groups.set(key, [actor]);
        }
    }
    return [...groups].flatMap(([key, members]) => {
        const buff = key.slice(0, key.lastIndexOf(' '));
        const { sharesHits, theme } = content.buffs?.[buff] ?? {};
        if (!sharesHits || !theme) return [];
        const spots = members.map(({ position }) => position);
        return [{ buff, theme, members, lines: joinAll(spots, sharesHits.within) }];
    });
}

/** How a hit gets from one to another in a net. */
export interface SharedWay {
    theme: Theme;
    /** Whom it comes to them from, who is the last one on the way. Nobody if whoever was hit is gone. */
    last: Actor | undefined;
    /** After how many seconds it is there. */
    seconds: number;
}

/** From whoever was hit to someone who shares it, along the lines, or straight if they aren't joined, such as if it killed them. */
export function findSharedWay(
    nets: readonly SharingNet[],
    from: Actor | undefined,
    to: number,
): SharedWay | undefined {
    const net = nets.find(({ members }) => members.some(({ id }) => id === to));
    if (!net) return undefined;
    const { members, lines, theme } = net;
    const start = members.findIndex(({ id }) => id === from?.id);
    const end = members.findIndex(({ id }) => id === to);
    /** Those it has got to, with whom from and how far that was. */
    const reached = new Map(start < 0 ? [] : [[start, { by: start, far: 0 }]]);
    for (const [here, { far }] of reached)
        for (const line of lines) {
            const there = line[0] === here ? line[1] : line[1] === here ? line[0] : undefined;
            if (there === undefined || reached.has(there)) continue;
            const step = measure(members[here]!.position, members[there]!.position);
            reached.set(there, { by: here, far: far + step });
        }
    const way = reached.get(end);
    const last = way ? members[way.by] : from;
    const far = way?.far ?? (from ? measure(from.position, members[end]!.position) : 0);
    return { theme, last, seconds: Math.min(LONGEST, far / RUNS) };
}

/** Above the head of whoever is part of it. */
export const getNetHeight = (content: Content, actor: Actor): number =>
    (getActorDef(content, actor).model?.height ?? 2 * getRadius(content, actor)) *
        getSize(content, actor) +
    0.35;
