import { appendFileSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import type { Attention } from '../net/attention.ts';
import { join } from 'node:path';
import { getMaxHealth } from '../sim/actorStats.ts';
import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Inventory } from '../sim/inventory.ts';
import { getWornItems } from '../sim/inventory.ts';
import type { Item } from '../sim/items.ts';
import type { ItemDrop } from '../sim/loot.ts';
import { getLevel } from '../sim/levels.ts';
import { getDifficulty, isTraining } from '../sim/rift.ts';
import { getStats } from '../sim/stats.ts';
import type { Actor, ActorInput, World } from '../sim/world.ts';

// How someone plays, for those who turn it on with `analytics` in the terminal: what they press, use, hit, wear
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

export interface AnalyticsLog {
    /** Follows all characters of someone from now on, or no longer. Returns the file. */
    follow(account: number, isWanted: boolean): string;
    /** Call when another world takes the place of the last, where the same numbers are the accounts of others. */
    leaveWorld(): void;
    /** Call with where the attention of a player went, as their client says. */
    attend(world: World, player: number, attention: Attention): void;
    /** Call after every tick. */
    watch(tick: WatchedTick): void;
}

/** What is only there to be drawn, or says again what others say, is left out. */
const KEPT: ReadonlySet<SimEvent['type']> = new Set([
    ...(['skill', 'hit', 'heal', 'use', 'travel', 'death'] as const),
    ...([
        'levelUp',
        'craft',
        'discovery',
        'betWon',
        'grab',
        'transform',
        'outfitFinished',
    ] as const),
]);

/** The names of files start with when they began, so they sort by age. */
const FILE_NAME = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.jsonl$/;
const MOST_BYTES = 500e6;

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

/** All of someone's things that could be read about, besides those on the ground. */
const listOwned = (world: World, { inventory, account }: Actor): Item[] => {
    const { locker = [], shelves = {} } = world.accounts?.[account ?? -1] ?? {};
    return [
        ...(inventory ? [...listCarried(inventory), ...getWornItems(inventory)] : []),
        ...[...locker, ...Object.values(shelves).flat()].map(({ item }) => item),
    ];
};

/** Deletes the oldest files until the rest takes no more than this. */
function makeRoom(folder: string, mostBytes: number) {
    const files = readdirSync(folder)
        .filter((name) => FILE_NAME.test(name))
        .sort()
        .reverse()
        .map((name) => join(folder, name));
    let bytes = 0;
    for (const file of files) {
        bytes += statSync(file).size;
        if (bytes > mostBytes) unlinkSync(file);
    }
}

/** What was last written about someone, to write only what is new. */
interface Known {
    /** The slot whose key is down. */
    held?: ActorInput['skill'];
    worn?: Inventory['worn'];
    chosen?: Actor['chosenSkills'];
    carried: ReadonlyMap<number, Item>;
}

/** Writes a file for each time the server runs, one JSON object per line, once somebody wants it. */
export function createAnalyticsLog(
    folder: string,
    commit: string | undefined,
    now = () => new Date(),
    mostBytes = MOST_BYTES,
): AnalyticsLog {
    const followed = new Set<number>();
    const known = new Map<number, Known>();
    const met = new Set<number>();
    /** Items that have been written with all that they have. */
    const described = new Set<number>();
    /** What lies on the ground that they could have, by the item's id. */
    let lying = new Map<number, ItemDrop>();
    let lastDrops: World['drops'] | undefined;
    let lastClosed: number | undefined;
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
        ...(actor.evasion && { evasionSpent: actor.evasion.spent }),
        ...(actor.barrier !== undefined && { barrier: actor.barrier }),
        buffs: Object.fromEntries(
            Object.entries(actor.buffs).map(([name, { stacks }]) => [name, stacks]),
        ),
        ...{ level: getLevel(content, actor), experience: actor.experience },
        ...{
            rift: now.rift?.level ?? (now.rift ? 1 : null),
            completedRift: now.completedRiftLevel ?? 0,
        },
        difficulty: (now.rift && getDifficulty(content.rift ?? {}, now.rift)?.key) ?? null,
        isRiftDone: now.rift?.completedAt !== undefined,
        scrap: now.accounts?.[actor.account ?? -1]?.scrap,
    });

    /** What fell for them, or for anyone, and what became of it. */
    const watchDrops = (now: World, players: readonly Actor[], inputs: WatchedTick['inputs']) => {
        const { tick } = now;
        const ids = new Set(players.map(({ id }) => id));
        const theirs = now.drops.filter(({ owner }) => owner === undefined || ids.has(owner));
        const next = new Map(theirs.map((drop) => [drop.item.id, drop]));
        for (const [id, { item, owner, position, unidentified }] of next) {
            if (lying.has(id)) continue;
            described.add(id);
            const isTossed = players.some((actor) => known.get(actor.id)?.carried.has(id));
            lines.push({
                ...{ tick, type: 'drop', item, position, isTossed },
                ...{ owner, isUnidentified: unidentified !== undefined },
            });
        }
        const picked = new Map(
            players.flatMap(({ id }) =>
                (inputs.get(id) ?? []).flatMap(({ item }) =>
                    item?.type === 'pickUp' ? [[item.drop, id] as const] : [],
                ),
            ),
        );
        for (const [item, { id: drop }] of lying) {
            if (next.has(item)) continue;
            const by = picked.get(drop);
            // With the rift goes everything that was left in it.
            const isLeft = by === undefined && now.riftsClosed !== lastClosed;
            const became = by === undefined ? (isLeft ? 'left' : 'taken') : 'picked';
            lines.push({ tick, type: 'dropGone', item, became, by });
        }
        lying = next;
        lastDrops = now.drops;
    };

    return {
        follow(account, isWanted) {
            const at = now().toISOString();
            if (!path) {
                path = join(folder, `${at.slice(0, 19).replaceAll(':', '-')}.jsonl`);
                try {
                    mkdirSync(folder, { recursive: true });
                    makeRoom(folder, mostBytes);
                } catch (error) {
                    console.warn('Could not tidy the analytics:', (error as Error).message);
                }
            }
            if (isWanted) followed.add(account);
            else followed.delete(account);
            lines.push({ type: isWanted ? 'begin' : 'end', at, account, commit });
            write();
            return path;
        },
        leaveWorld() {
            followed.clear();
        },
        attend(now, player, attention) {
            const actor = now.actors.find(({ id }) => id === player);
            if (actor?.account === undefined || !followed.has(actor.account)) return;
            if (isTraining(now, actor)) return;
            const { tick } = now;
            for (const id of Object.keys(attention.read).map(Number)) {
                if (described.has(id)) continue;
                const item =
                    now.drops.find((drop) => drop.item.id === id)?.item ??
                    listOwned(now, actor).find((one) => one.id === id);
                if (item) lines.push({ tick, type: 'item', item });
                described.add(id);
            }
            lines.push({ tick, type: 'attention', at: Date.now(), id: player, ...attention });
            // The world may stand still meanwhile, and then nothing else writes.
            write();
        },
        watch(watched) {
            if (followed.size === 0) return;
            const { content, inputs, events } = watched;
            // Another world gives the same ids to others.
            if (world !== watched.world) {
                world = watched.world;
                known.clear();
                met.clear();
                described.clear();
                lying = new Map();
                lastDrops = lastClosed = undefined;
            }
            const { tick, actors } = world;
            // What someone only tries out says nothing about how they play.
            const trying = world;
            const players = actors.filter(
                (actor) =>
                    actor.account !== undefined &&
                    followed.has(actor.account) &&
                    !isTraining(trying, actor),
            );
            if (world.drops !== lastDrops && players.length > 0) watchDrops(world, players, inputs);
            lastClosed = world.riftsClosed;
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
