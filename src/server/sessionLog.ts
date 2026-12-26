import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { getMaxHealth } from '../sim/actorStats.ts';
import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Inventory } from '../sim/inventory.ts';
import type { Item } from '../sim/items.ts';
import { getLevel } from '../sim/levels.ts';
import { getStats } from '../sim/stats.ts';
import type { Actor, ActorInput, World } from '../sim/world.ts';

// How someone plays, for those who turn it on with `record` in the terminal: what they press, use, hit, wear
// and find. It stays on this computer. It is for questions such as which skills are never used, how long
// enemies take to fall, and what happened before a death.

/** What a tick was made of. */
export interface WatchedTick {
    content: Content;
    world: World;
    /** What each player sent since the last one, which can be several or none. */
    inputs: ReadonlyMap<number, readonly ActorInput[]>;
    events: readonly SimEvent[];
}

export interface SessionLog {
    /** Follows all characters of someone from now on, or no longer. Returns the file. */
    follow(account: number, isWanted: boolean): string;
    /** Call after every tick. */
    watch(tick: WatchedTick): void;
}

/** What is only there to be drawn, or says again what others say, is left out. */
const KEPT: ReadonlySet<SimEvent['type']> = new Set([
    ...(['skill', 'hit', 'heal', 'use', 'travel', 'death'] as const),
    ...(['levelUp', 'craft', 'discovery', 'betWon', 'grab', 'transform'] as const),
]);

/** Lines are written together, once in so many ticks. What is left when the server stops is lost. */
const WRITE_TICKS = TICK_RATE;

const round = (_: string, value: unknown) =>
    typeof value === 'number' ? Math.round(value * 100) / 100 : value;

/** Everything they carry, apart from what they wear. */
const listCarried = ({ bag, held }: Inventory): Item[] => [
    ...bag.map(({ item }) => item),
    ...(held ? [held] : []),
];

const listInvolved = (event: SimEvent): number[] =>
    [
        'actor' in event ? event.actor : undefined,
        'source' in event ? event.source : undefined,
        'target' in event ? event.target : undefined,
    ].filter((id) => id !== undefined);

/** What was last written about someone, to write only what is new. */
interface Known {
    /** The slot whose key is down. */
    held?: ActorInput['skill'];
    worn?: Inventory['worn'];
    chosen?: Actor['chosenSkills'];
    carried: ReadonlyMap<number, Item>;
}

/** Writes a file for each time the server runs, one JSON object per line, once somebody wants it. */
export function createSessionLog(
    folder: string,
    commit: string | undefined,
    now = () => new Date(),
): SessionLog {
    const followed = new Set<number>();
    const known = new Map<number, Known>();
    const met = new Set<number>();
    let world: World | undefined;
    let path: string | undefined;
    let lines: object[] = [];

    const write = () => {
        if (!path || lines.length === 0) return;
        const text = lines.map((line) => `${JSON.stringify(line, round)}\n`).join('');
        lines = [];
        try {
            mkdirSync(folder, { recursive: true });
            appendFileSync(path, text);
        } catch (error) {
            console.warn('Could not record the session:', (error as Error).message);
        }
    };

    /** Introduces an enemy or friend once, as everything else only has their id. */
    const meet = (content: Content, tick: number, actor: Actor) => {
        if (met.has(actor.id)) return;
        met.add(actor.id);
        const { id, kind, buffs } = actor;
        const maxHealth = getMaxHealth(content, actor);
        lines.push({ tick, type: 'met', id, kind, maxHealth, buffs: Object.keys(buffs) });
    };

    const describeGear = (content: Content, tick: number, actor: Actor) => {
        const { id, kind, inventory, chosenSkills } = actor;
        const stats = Object.fromEntries(
            Object.entries(getStats(content, actor)).filter(([, value]) => value !== 0),
        );
        return { tick, type: 'gear', id, kind, worn: inventory?.worn, chosenSkills, stats };
    };

    const describeState = (content: Content, now: World, actor: Actor) => ({
        ...{ tick: now.tick, type: 'state', id: actor.id, position: actor.position },
        ...{ health: actor.health, maxHealth: getMaxHealth(content, actor) },
        ...(actor.barrier && { barrier: actor.barrier.left }),
        buffs: Object.fromEntries(
            Object.entries(actor.buffs).map(([name, { stacks }]) => [name, stacks]),
        ),
        ...{ level: getLevel(content, actor), experience: actor.experience },
        ...{ rift: now.rift?.level ?? (now.rift ? 1 : null), openRift: now.openRiftLevel },
        isRiftDone: now.rift?.completedAt !== undefined,
        scrap: now.accounts?.[actor.account ?? -1]?.scrap,
    });

    return {
        follow(account, isWanted) {
            const at = now().toISOString();
            path ??= join(folder, `${at.slice(0, 19).replaceAll(':', '-')}.jsonl`);
            if (isWanted) followed.add(account);
            else followed.delete(account);
            lines.push({ type: isWanted ? 'begin' : 'end', at, account, commit });
            write();
            return path;
        },
        watch(watched) {
            if (followed.size === 0) return;
            const { content, inputs, events } = watched;
            // Another world gives the same ids to others.
            if (world !== watched.world) {
                world = watched.world;
                known.clear();
                met.clear();
            }
            const { tick, actors } = world;
            const players = actors.filter(
                ({ account }) => account !== undefined && followed.has(account),
            );
            for (const actor of players) {
                const { id, inventory, chosenSkills } = actor;
                const last = known.get(id);
                let held = last?.held;
                for (const { skill } of inputs.get(id) ?? []) {
                    if (skill !== undefined && skill !== held)
                        lines.push({ tick, type: 'press', id, slot: skill });
                    held = skill;
                }
                if (!last || last.worn !== inventory?.worn || last.chosen !== chosenSkills)
                    lines.push(describeGear(content, tick, actor));
                const carried = new Map(
                    inventory ? listCarried(inventory).map((item) => [item.id, item]) : [],
                );
                // At first, everything they have.
                const had = last?.carried ?? new Map<number, Item>();
                const got = [...carried.values()].filter((item) => !had.has(item.id));
                const lost = [...had.keys()].filter((item) => !carried.has(item));
                if (got.length > 0 || lost.length > 0)
                    lines.push({ tick, type: 'bag', id, got, lost });
                if (!last || tick % TICK_RATE === 0)
                    lines.push(describeState(content, world, actor));
                known.set(id, {
                    ...(held !== undefined && { held }),
                    ...(inventory && { worn: inventory.worn }),
                    ...(chosenSkills && { chosen: chosenSkills }),
                    carried,
                });
            }
            const ids = new Set(players.map(({ id }) => id));
            for (const event of events) {
                if (!KEPT.has(event.type)) continue;
                const involved = listInvolved(event);
                const isAboutThem = involved.some((id) => ids.has(id));
                // Whoever they fought counts too, whatever killed them in the end.
                if (!isAboutThem && !(event.type === 'death' && met.has(event.actor))) continue;
                for (const one of actors) if (involved.includes(one.id)) meet(content, tick, one);
                lines.push({ tick, ...event });
            }
            if (tick % WRITE_TICKS === 0) write();
        },
    };
}
