import type { Account } from '../sim/accounts.ts';
import { EMPTY_COLLECTION } from '../sim/collection.ts';
import { getTurn } from '../sim/skills.ts';
import { getShownState } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Entity } from '../sim/entities.ts';
import type { SimEvent } from '../sim/events.ts';
import type { BagItem, Inventory } from '../sim/inventory.ts';
import type { Item, ItemState } from '../sim/items.ts';
import type { ItemDrop } from '../sim/loot.ts';
import { UNKNOWN_KIND } from '../sim/loot.ts';
import type { Tie } from '../sim/ties.ts';
import type { Actor, World } from '../sim/world.ts';
import { createReader, createWriter } from './bytes.ts';

/** The speed is sent in steps of a fiftieth. Nothing at all means that the game is paused. */
const SPEED_STEPS = 50;

export interface Snapshot {
    tick: number;
    paused: boolean;
    /** How fast time passes, if not as usual. */
    speed?: number;
    /** The last input from the receiving player that this includes. */
    ack: number;
    /**
     * The receiving player is exact. Everyone else is rounded, and lacks what clients have no use
     * for: their velocity, aim, leftover, luck, cooldowns and respawn time are placeholders,
     * as is everything about their buffs but the stacks. Of their inventory, only what they wear
     * is there, and of their barrier only what is left. Their resistances are whole, and
     * their experience is exact. Of what the
     * affixes of anyone's items remember, only what they show is there, see `AffixDef.shown`.
     */
    actors: Actor[];
    /** See `World.plainEntities`. Exact, because players bump into them. */
    plainEntities: readonly Entity[];
    /** See `World.drops`. Of an unidentified unique, only its id and shape, see `ItemDrop`. */
    drops: readonly ItemDrop[];
    /** See `World.ties`. */
    ties?: readonly Tie[];
    /** See `World.accounts`. Clients only get their own. */
    accounts?: World['accounts'];
    /** Everything that happened since the previous snapshot. */
    events: TimedEvent[];
}

export interface TimedEvent {
    tick: number;
    event: SimEvent;
}

// Rounding for everyone but the receiving player, in steps per unit.
const POSITION_STEPS = 256;
const HEALTH_STEPS = 16;
const STAMINA_STEPS = 8;
const ELAPSED_STEPS = 16;
/** Steps in a full turn. */
const FACING_STEPS = 256;
const EVENT_DECIMALS = 1000;

// Which parts of an actor follow.
const KIND = 1;
const POSITION = 2;
const FACING = 4;
const HEALTH = 8;
const ACTION = 16;
const LABEL = 32;
const BUFFS = 64;
const STAMINA = 128;
const WORN = 256;
const BARRIER = 512;
const EXPERIENCE = 1024;
const WHO = 2048;
const RIDES_ON = 4096;
const CARRIED_BY = 8192;

// What follows about the receiving player.
const OWN = 1;
const OWN_LABEL = 2;
/** Also in that byte: whether any of the entities that aren't actors came, went or changed. */
const ENTITIES = 4;
const OWN_INVENTORY = 8;
const DROPS = 16;
const OWN_ABLATION = 32;
/** What the affixes of what it carries remember, where that changed. */
const OWN_ITEM_STATES = 64;
const TIES = 128;
const OWN_WHO = 256;
const OWN_ACCOUNT = 512;

/** Who a player is and which skills they chose, apart from their class, as text. Empty for everyone else. */
function describeWho({ name, body, gender, chosenSkills }: Actor): string {
    const who: Who = {
        ...(name !== undefined && { name }),
        ...(body !== undefined && { body }),
        ...(gender && { gender }),
        ...(chosenSkills && { chosenSkills }),
    };
    return Object.keys(who).length > 0 ? JSON.stringify(who) : '';
}
type Who = Pick<Actor, 'name' | 'body' | 'gender' | 'chosenSkills'>;
const readWho = (text: string): Who => (text === '' ? {} : (JSON.parse(text) as Who));

/** What an item rolled, as text, and what it remembers if given. Empty for a plain item. */
function describeRolls({ level, affixes, name, count }: Item, state?: ItemState): string {
    const rolls = {
        ...(level !== undefined && { level }),
        ...(affixes && { affixes }),
        ...(name !== undefined && { name }),
        ...(count !== undefined && { count }),
        ...(state && { state }),
    };
    return Object.keys(rolls).length > 0 ? JSON.stringify(rolls) : '';
}

const readRolls = (text: string): Partial<Item> =>
    text === '' ? {} : (JSON.parse(text) as Partial<Item>);

/** What someone carries, in the bag, on the body and in the hand. */
const getCarried = ({ bag, worn, held }: Inventory): Item[] => [
    ...bag.map(({ item }) => item),
    ...new Set(Object.values(worn)),
    ...(held ? [held] : []),
];

/** What others wear has rolled, by item id, as text. Worked out once for each set of it. */
const wornRolls = new WeakMap<object, string>();
function describeWornRolls(worn: Inventory['worn']): string {
    const known = wornRolls.get(worn);
    if (known !== undefined) return known;
    const rolls = Object.fromEntries(
        [...new Set(Object.values(worn))].flatMap((item) => {
            const text = describeRolls(item);
            return text === '' ? [] : [[item.id, readRolls(text)]];
        }),
    );
    const text = Object.keys(rolls).length > 0 ? JSON.stringify(rolls) : '';
    wornRolls.set(worn, text);
    return text;
}

/** An item as its carrier hears of it: with only what its affixes show of what they remember. */
function showItem(content: Content, item: Item): Item {
    if (!item.state && !item.extra) return item;
    const heard = { ...item };
    delete heard.state;
    delete heard.extra;
    const state = getShownState(content, item.state);
    return state ? { ...heard, state } : heard;
}

const showWorn = (content: Content, worn: Inventory['worn']): Inventory['worn'] =>
    Object.fromEntries(Object.entries(worn).map(([slot, item]) => [slot, showItem(content, item)]));

/** What someone carries, as they hear of it, see `showItem`. */
const showPlaced = <Placed extends BagItem>(
    content: Content,
    placed: readonly Placed[],
): Placed[] => placed.map((one) => ({ ...one, item: showItem(content, one.item) }));

const showInventory = (content: Content, { bag, worn, held, dormant }: Inventory): Inventory => ({
    bag: showPlaced(content, bag),
    worn: showWorn(content, worn),
    ...(held && { held: showItem(content, held) }),
    ...(dormant && { dormant: showWorn(content, dormant) }),
});

/** What changed of what a player has in the town: all of it if `id` is another one than before. */
interface AccountChange extends Partial<Account> {
    id: number;
}

/** What to tell a player of what they have in the town. Every part is replaced, never changed. */
function showAccount(
    content: Content,
    id: number,
    { locker, scrap, shelves, clothes, paid, collection }: Account,
    known: Account | undefined,
): AccountChange {
    const changed = Object.entries(shelves).filter(([name, one]) => one !== known?.shelves[name]);
    return {
        id,
        ...(locker !== known?.locker && { locker: showPlaced(content, locker) }),
        ...(scrap !== known?.scrap && { scrap }),
        ...(paid !== known?.paid && { paid }),
        ...(collection !== known?.collection && { collection }),
        ...(clothes !== known?.clothes && {
            clothes: Object.fromEntries(
                Object.entries(clothes).map(([shop, items]) => [
                    shop,
                    items.map((item) => showItem(content, item)),
                ]),
            ),
        }),
        ...(changed.length > 0 && {
            shelves: Object.fromEntries(
                changed.map(([name, shelf]) => [name, showPlaced(content, shelf)]),
            ),
        }),
    };
}

/** What the affixes of an item show of what they remember, as text, to tell when it changes. */
const describeShown = (content: Content, state: ItemState | undefined): string =>
    JSON.stringify(getShownState(content, state)?.affixes ?? {});

/** An actor in whole steps. `kind` and `skill` are positions in the list of names. */
interface Rough {
    kind: number;
    /** See `describeWho`. */
    who: string;
    x: number;
    y: number;
    facing: number;
    health: number;
    /** One more than the position of the name. 0 means no action. */
    skill: number;
    executed: number;
    elapsed: number;
    /** Whose turn it is of two weapons, 0 or 1, see `getTurn`. */
    turn: number;
    /** One more than the steps of `Action.heading`. 0 means that there is none. */
    heading: number;
    /** Empty if there is none. */
    label: string;
    /** Pairs of a name's position and its stacks, such as `3:1,8:2`. */
    buffs: string;
    /** One more than the steps left. 0 means that it is full, or that there is none. */
    stamina: number;
    /** Triples of the positions of a slot's name and the item's kind, and the item's id. */
    worn: string;
    /** What those items rolled, by id, or empty if they are plain. */
    rolls: string;
    /** One more than the steps left. 0 means that it is full, or that there is none. */
    barrier: number;
    /** Exact, as their level goes by it. -1 if there is none. */
    experience: number;
    /** One more than the id of whom it rides on. 0 means nobody. */
    ridesOn: number;
    /** The same of whoever carries it. */
    carriedBy: number;
}

const UNKNOWN: Rough = {
    kind: -1,
    who: '',
    x: 0,
    y: 0,
    facing: 0,
    health: 0,
    skill: 0,
    executed: 0,
    elapsed: 0,
    turn: 0,
    heading: 0,
    label: '',
    buffs: '',
    stamina: 0,
    worn: '',
    rolls: '',
    barrier: 0,
    experience: -1,
    ridesOn: 0,
    carriedBy: 0,
};

/** An angle in whole steps, from 0 up to a full turn. */
const toSteps = (angle: number): number => {
    const steps = Math.round((angle / (Math.PI * 2)) * FACING_STEPS);
    return ((steps % FACING_STEPS) + FACING_STEPS) % FACING_STEPS;
};
const fromSteps = (steps: number): number => (steps / FACING_STEPS) * Math.PI * 2;

/** Both sides assume that actions progress by one per tick, so only exceptions are sent. */
const afterTicks = (rough: Rough, ticks: number): Rough =>
    rough.skill > 0 ? { ...rough, elapsed: rough.elapsed + ticks * ELAPSED_STEPS } : rough;

/**
 * Encodes snapshots for one player, each as the difference from the one before. That relies on the
 * connection delivering every message in order.
 */
export function createSnapshotEncoder(content: Content, ownId: number) {
    const names = new Map<string, number>();
    let known = new Map<number, Rough>();
    let knownExact: number[] = [];
    let knownLabel = '';
    let knownWho = '';
    let knownEntities: Snapshot['plainEntities'] = [];
    let knownDrops: Snapshot['drops'] = [];
    let knownTies: Snapshot['ties'];
    let knownInventory: Inventory | undefined;
    let knownAblation: Actor['ablation'];
    let knownAccount: { id: number; has: Account } | undefined;
    /**
     * The version of what each item that the player carries remembers, as last looked at, and what
     * it showed then.
     */
    let knownStates = new Map<number, { version: number; shown: string }>();
    let lastTick = 0;

    const nameOf = (name: string) => names.get(name) ?? 0;

    const toExact = (actor: Actor): number[] => {
        const { id, kind, position, velocity, facing, health, respawnIn, leftover, action } = actor;
        return [
            id,
            nameOf(kind),
            position.x,
            position.y,
            velocity.x,
            velocity.y,
            facing,
            health,
            respawnIn,
            leftover,
            action ? nameOf(action.skill) + 1 : 0,
            action?.executed ? 1 : 0,
            action?.elapsed ?? 0,
            action?.aim.x ?? 0,
            action?.aim.y ?? 0,
            actor.luck,
            actor.barrier?.left ?? -1,
            actor.barrier?.since ?? 0,
            actor.pace?.still ?? -1,
            actor.pace?.moved ?? 0,
            actor.sinceDodge ?? -1,
            actor.experience ?? -1,
            actor.swings ?? -1,
            action?.heading ?? -1,
            actor.inGroup ? 1 : 0,
            action?.ally ?? -1,
            actor.pace?.sinceRest ?? 0,
            actor.ridesOn ?? -1,
            actor.carriedBy ?? -1,
            actor.runOut ?? -1,
        ];
    };

    const toRough = (actor: Actor): Rough => {
        const { kind, position, facing, health, action, buffs, stamina } = actor;
        const { label = '', inventory, barrier, experience = -1 } = actor;
        return {
            kind: nameOf(kind),
            who: describeWho(actor),
            x: Math.round(position.x * POSITION_STEPS),
            y: Math.round(position.y * POSITION_STEPS),
            facing: toSteps(facing),
            // Round up, so that nobody looks dead before they are.
            health: Math.ceil(health * HEALTH_STEPS),
            skill: action ? nameOf(action.skill) + 1 : 0,
            executed: action?.executed ? 1 : 0,
            elapsed: action ? Math.round(action.elapsed * ELAPSED_STEPS) : 0,
            turn: action ? getTurn(actor) % 2 : 0,
            heading: action?.heading === undefined ? 0 : toSteps(action.heading) + 1,
            label,
            buffs: Object.entries(buffs)
                .map(([name, { stacks }]) => `${nameOf(name)}:${stacks}`)
                .join(),
            stamina: stamina === undefined ? 0 : Math.ceil(stamina * STAMINA_STEPS) + 1,
            worn: Object.entries(inventory?.worn ?? {})
                .map(([slot, item]) => `${nameOf(slot)}:${nameOf(item.kind)}:${item.id}`)
                .join(),
            rolls: inventory ? describeWornRolls(inventory.worn) : '',
            barrier: barrier ? Math.ceil(barrier.left * HEALTH_STEPS) + 1 : 0,
            experience,
            ridesOn: (actor.ridesOn ?? -1) + 1,
            carriedBy: (actor.carriedBy ?? -1) + 1,
        };
    };

    return (snapshot: Snapshot): Uint8Array<ArrayBuffer> => {
        const {
            tick,
            paused,
            speed = 1,
            ack,
            actors,
            plainEntities,
            drops,
            ties,
            accounts,
            events,
        } = snapshot;
        const writer = createWriter();
        writer.uint(tick);
        writer.byte(paused ? 0 : Math.round(speed * SPEED_STEPS));
        writer.uint(ack);

        const newNames = new Set<string>();
        for (const { kind } of plainEntities) if (!names.has(kind)) newNames.add(kind);
        for (const { item, unidentified } of drops)
            if (!unidentified && !names.has(item.kind)) newNames.add(item.kind);
        for (const { id, kind, action, cooldowns, buffs, inventory } of actors) {
            if (!names.has(kind)) newNames.add(kind);
            const used = [
                ...Object.keys(buffs),
                ...Object.entries(inventory?.worn ?? {})
                    .flat()
                    .map((part) => (typeof part === 'string' ? part : part.kind)),
                ...(action ? [action.skill] : []),
                ...(id === ownId ? Object.keys(cooldowns) : []),
            ];
            for (const name of used) if (!names.has(name)) newNames.add(name);
        }
        writer.uint(newNames.size);
        for (const name of newNames) {
            names.set(name, names.size);
            writer.text(name);
        }

        const own = actors.find(({ id }) => id === ownId);
        const exact = own ? toExact(own) : [];
        const changes = exact.flatMap((value, index) =>
            Object.is(value, knownExact[index]) ? [] : [{ value, index }],
        );
        const label = own?.label ?? '';
        const who = own ? describeWho(own) : '';
        const inventory = own?.inventory;
        const ablation = own?.ablation;
        const accountId = own?.account ?? -1;
        const account = accounts?.[accountId];
        const carried = inventory ? getCarried(inventory) : [];
        const look = (state: ItemState | undefined) => ({
            version: state?.version ?? 0,
            shown: describeShown(content, state),
        });
        if (inventory !== knownInventory)
            knownStates = new Map(carried.map(({ id, state }) => [id, look(state)]));
        // Only what it shows is sent, and only if that changed.
        const changedStates = carried.flatMap(({ id, state }) => {
            const known = knownStates.get(id);
            if (!state || state.version === known?.version) return [];
            const now = look(state);
            knownStates.set(id, now);
            if (now.shown === known?.shown) return [];
            return [{ id, state: getShownState(content, state) ?? { ...state, affixes: {} } }];
        });
        writer.uint(
            (own ? OWN : 0) |
                (label !== knownLabel ? OWN_LABEL : 0) |
                (plainEntities !== knownEntities ? ENTITIES : 0) |
                (inventory !== knownInventory ? OWN_INVENTORY : 0) |
                (drops !== knownDrops ? DROPS : 0) |
                (ablation !== knownAblation ? OWN_ABLATION : 0) |
                (changedStates.length > 0 ? OWN_ITEM_STATES : 0) |
                (ties !== knownTies ? TIES : 0) |
                (who !== knownWho ? OWN_WHO : 0) |
                (account !== knownAccount?.has ? OWN_ACCOUNT : 0),
        );
        if (plainEntities !== knownEntities) {
            const staying = new Set(plainEntities.map(({ id }) => id));
            const gone = knownEntities.filter(({ id }) => !staying.has(id));
            writer.uint(gone.length);
            for (const { id } of gone) writer.uint(id);
            // They are replaced, never changed, so those that are still the same object are known.
            const before = new Set(knownEntities);
            const changed = plainEntities.filter((entity) => !before.has(entity));
            writer.uint(changed.length);
            for (const { id, kind, position, turn = 0 } of changed) {
                writer.uint(id);
                writer.uint(nameOf(kind));
                writer.float(position.x);
                writer.float(position.y);
                writer.float(turn);
            }
            knownEntities = plainEntities;
        }
        if (drops !== knownDrops) {
            const staying = new Set(drops.map(({ id }) => id));
            const gone = knownDrops.filter(({ id }) => !staying.has(id));
            writer.uint(gone.length);
            for (const { id } of gone) writer.uint(id);
            const before = new Set(knownDrops);
            const changed = drops.filter((drop) => !before.has(drop));
            writer.uint(changed.length);
            for (const drop of changed) {
                const { item, position, from, droppedAt, owner, freeAt, unidentified } = drop;
                writer.uint(item.id);
                // One more than the position of its kind's name, or 0 and its shape if unidentified.
                writer.uint(unidentified ? 0 : nameOf(item.kind) + 1);
                writer.text(
                    unidentified
                        ? unidentified.shape.join('/')
                        : describeRolls(item, getShownState(content, item.state)),
                );
                for (const value of [position.x, position.y, from.x, from.y]) writer.float(value);
                writer.uint(droppedAt);
                writer.uint(owner === undefined ? 0 : owner + 1);
                if (owner !== undefined) writer.uint(freeAt ?? 0);
            }
            knownDrops = drops;
        }
        // There are few, and they are replaced now and then.
        if (ties !== knownTies) writer.text(JSON.stringify(ties ?? [], roundNumbers));
        knownTies = ties;
        // Rarely changes, and only one player hears about it.
        if (inventory !== knownInventory)
            writer.text(inventory ? JSON.stringify(showInventory(content, inventory)) : '');
        knownInventory = inventory;
        if (account !== knownAccount?.has) {
            const known = knownAccount?.id === accountId ? knownAccount.has : undefined;
            const change = account && showAccount(content, accountId, account, known);
            writer.text(change ? JSON.stringify(change) : '');
            knownAccount = account && { id: accountId, has: account };
        }
        // Changed in place, rarely, so only those that did.
        if (changedStates.length > 0) {
            writer.uint(changedStates.length);
            for (const { id, state } of changedStates) {
                writer.uint(id);
                writer.text(JSON.stringify(state));
            }
        }
        // Replaced, never changed, and only while something wears it down or it refills.
        if (ablation !== knownAblation) writer.text(ablation ? JSON.stringify(ablation) : '');
        knownAblation = ablation;
        if (label !== knownLabel) writer.text(label);
        knownLabel = label;
        if (who !== knownWho) writer.text(who);
        knownWho = who;
        writer.uint(changes.reduce((mask, { index }) => mask | (1 << index), 0));
        for (const { value } of changes) writer.float(value);
        const cooling = Object.entries(own?.cooldowns ?? {});
        writer.uint(cooling.length);
        for (const [skill, ticks] of cooling) {
            writer.uint(nameOf(skill));
            writer.float(ticks);
        }
        const ownBuffs = Object.entries(own?.buffs ?? {});
        writer.uint(ownBuffs.length);
        for (const [name, { stacks, ticksLeft, source, from }] of ownBuffs) {
            writer.uint(nameOf(name));
            writer.uint(stacks);
            writer.float(ticksLeft);
            writer.uint(source);
            writer.byte(from ? 1 : 0);
            if (from) for (const value of [from.x, from.y]) writer.float(value);
        }
        knownExact = exact;

        const others = actors.filter(({ id }) => id !== ownId).sort((a, b) => a.id - b.id);
        const next = new Map(others.map((actor) => [actor.id, toRough(actor)]));
        const gone = [...known.keys()].filter((id) => !next.has(id));
        writer.uint(gone.length);
        for (const id of gone) writer.uint(id);

        const updates = [...next].flatMap(([id, now]) => {
            const before = afterTicks(known.get(id) ?? UNKNOWN, tick - lastTick);
            const parts =
                (now.kind !== before.kind ? KIND : 0) |
                (now.who !== before.who ? WHO : 0) |
                (now.x !== before.x || now.y !== before.y ? POSITION : 0) |
                (now.facing !== before.facing ? FACING : 0) |
                (now.health !== before.health ? HEALTH : 0) |
                (now.label !== before.label ? LABEL : 0) |
                (now.buffs !== before.buffs ? BUFFS : 0) |
                (now.stamina !== before.stamina ? STAMINA : 0) |
                (now.worn !== before.worn || now.rolls !== before.rolls ? WORN : 0) |
                (now.barrier !== before.barrier ? BARRIER : 0) |
                (now.experience !== before.experience ? EXPERIENCE : 0) |
                (now.ridesOn !== before.ridesOn ? RIDES_ON : 0) |
                (now.carriedBy !== before.carriedBy ? CARRIED_BY : 0) |
                (now.skill !== before.skill ||
                now.executed !== before.executed ||
                now.turn !== before.turn ||
                now.heading !== before.heading ||
                now.elapsed !== before.elapsed
                    ? ACTION
                    : 0);
            return parts > 0 ? [{ id, now, before, parts }] : [];
        });
        writer.uint(updates.length);
        let previousId = 0;
        for (const { id, now, before, parts } of updates) {
            writer.uint(id - previousId);
            previousId = id;
            writer.uint(parts);
            if (parts & KIND) writer.uint(now.kind);
            if (parts & WHO) writer.text(now.who);
            if (parts & POSITION) {
                writer.int(now.x - before.x);
                writer.int(now.y - before.y);
            }
            if (parts & FACING) writer.byte(now.facing);
            if (parts & HEALTH) writer.uint(now.health);
            if (parts & LABEL) writer.text(now.label);
            if (parts & BUFFS) {
                const buffs = now.buffs === '' ? [] : now.buffs.split(',');
                writer.uint(buffs.length);
                for (const number of buffs.flatMap((buff) => buff.split(':')))
                    writer.uint(Number(number));
            }
            if (parts & STAMINA) writer.uint(now.stamina);
            if (parts & WORN) {
                const worn = now.worn === '' ? [] : now.worn.split(',');
                writer.uint(worn.length);
                for (const number of worn.flatMap((one) => one.split(':')))
                    writer.uint(Number(number));
                writer.text(now.rolls);
            }
            if (parts & BARRIER) writer.uint(now.barrier);
            if (parts & EXPERIENCE) writer.float(now.experience);
            if (parts & RIDES_ON) writer.uint(now.ridesOn);
            if (parts & CARRIED_BY) writer.uint(now.carriedBy);
            if (parts & ACTION) {
                writer.uint(now.skill);
                if (now.skill > 0) {
                    writer.byte(now.executed + now.turn * 2 + (now.heading > 0 ? 4 : 0));
                    writer.uint(now.elapsed);
                    if (now.heading > 0) writer.byte(now.heading - 1);
                }
            }
        }
        known = next;
        lastTick = tick;

        writer.text(events.length > 0 ? JSON.stringify(events, roundNumbers) : '');
        return writer.finish();
    };
}

const roundNumbers = (_key: string, value: unknown): unknown =>
    typeof value === 'number' ? Math.round(value * EVENT_DECIMALS) / EVENT_DECIMALS : value;

/** What a player has in the town after what `showAccount` told. */
function changeAccount(
    before: { id: number; has: Account } | undefined,
    { id, shelves, ...change }: AccountChange,
): { id: number; has: Account } {
    const known =
        before?.id === id
            ? before.has
            : {
                  ...{ locker: [], scrap: 0, shelves: {}, clothes: {}, paid: {} },
                  collection: EMPTY_COLLECTION,
              };
    return { id, has: { ...known, ...change, shelves: { ...known.shelves, ...shelves } } };
}

/** Decodes what one encoder produced, in the same order. */
export function createSnapshotDecoder() {
    const names: string[] = [];
    const known = new Map<number, Rough>();
    let exact: number[] = [];
    let cooldowns: Actor['cooldowns'] = {};
    let ownBuffs: Actor['buffs'] = {};
    let label = '';
    let who: Who = {};
    let plainEntities: Snapshot['plainEntities'] = [];
    let drops: Snapshot['drops'] = [];
    let ties: readonly Tie[] = [];
    let inventory: Inventory | undefined;
    let ablation: Actor['ablation'];
    let account: { id: number; has: Account } | undefined;
    let lastTick = 0;

    const nameAt = (index: number) => names[index] ?? '';

    const fromExact = (): Actor => {
        const at = (index: number) => exact[index] ?? 0;
        const skill = at(10);
        return {
            id: at(0),
            kind: nameAt(at(1)),
            ...who,
            position: { x: at(2), y: at(3) },
            velocity: { x: at(4), y: at(5) },
            facing: at(6),
            health: at(7),
            respawnIn: at(8),
            leftover: at(9),
            luck: at(15),
            cooldowns,
            buffs: ownBuffs,
            ...(label && { label }),
            ...(inventory && { inventory }),
            ...(account && { account: account.id }),
            ...(at(16) >= 0 && { barrier: { left: at(16), since: at(17) } }),
            ...(at(18) >= 0 && { pace: { still: at(18), moved: at(19), sinceRest: at(26) } }),
            ...(at(20) >= 0 && { sinceDodge: at(20) }),
            ...(at(21) >= 0 && { experience: at(21) }),
            ...(at(22) >= 0 && { swings: at(22) }),
            ...(at(24) === 1 && { inGroup: true }),
            ...((exact[27] ?? -1) >= 0 && { ridesOn: at(27) }),
            ...((exact[28] ?? -1) >= 0 && { carriedBy: at(28) }),
            ...((exact[29] ?? -1) >= 0 && { runOut: at(29) }),
            ...(ablation && { ablation }),
            action:
                skill > 0
                    ? {
                          skill: nameAt(skill - 1),
                          executed: at(11) === 1,
                          elapsed: at(12),
                          aim: { x: at(13), y: at(14) },
                          ...(at(23) >= 0 && { heading: at(23) }),
                          ...(at(25) >= 0 && { ally: at(25) }),
                      }
                    : null,
        };
    };

    const toBuffs = (text: string): Actor['buffs'] => {
        if (text === '') return {};
        return Object.fromEntries(
            text.split(',').map((buff) => {
                const [name = 0, stacks = 0] = buff.split(':').map(Number);
                return [nameAt(name), { stacks, ticksLeft: Infinity, source: 0 }];
            }),
        );
    };

    const toWorn = (text: string, rollsText: string): Inventory['worn'] => {
        const rolls = rollsText === '' ? {} : (JSON.parse(rollsText) as Record<number, object>);
        return Object.fromEntries(
            text.split(',').map((one) => {
                const [slot = 0, kind = 0, itemId = 0] = one.split(':').map(Number);
                return [nameAt(slot), { id: itemId, kind: nameAt(kind), ...rolls[itemId] }];
            }),
        );
    };

    const fromRough = (id: number, rough: Rough): Actor => {
        const position = { x: rough.x / POSITION_STEPS, y: rough.y / POSITION_STEPS };
        return {
            id,
            kind: nameAt(rough.kind),
            ...readWho(rough.who),
            position,
            velocity: { x: 0, y: 0 },
            facing: fromSteps(rough.facing),
            health: rough.health / HEALTH_STEPS,
            respawnIn: 0,
            leftover: 0,
            luck: 0,
            cooldowns: {},
            buffs: toBuffs(rough.buffs),
            ...(rough.stamina > 0 && { stamina: (rough.stamina - 1) / STAMINA_STEPS }),
            ...(rough.label && { label: rough.label }),
            ...(rough.worn && { inventory: { bag: [], worn: toWorn(rough.worn, rough.rolls) } }),
            ...(rough.barrier > 0 && {
                barrier: { left: (rough.barrier - 1) / HEALTH_STEPS, since: 0 },
            }),
            ...(rough.experience >= 0 && { experience: rough.experience }),
            ...(rough.ridesOn > 0 && { ridesOn: rough.ridesOn - 1 }),
            ...(rough.carriedBy > 0 && { carriedBy: rough.carriedBy - 1 }),
            // As many as it takes for `getTurn` to say the same here.
            ...(rough.turn + rough.executed > 0 && { swings: rough.turn + rough.executed }),
            action:
                rough.skill > 0
                    ? {
                          skill: nameAt(rough.skill - 1),
                          executed: rough.executed === 1,
                          elapsed: rough.elapsed / ELAPSED_STEPS,
                          aim: { ...position },
                          ...(rough.heading > 0 && { heading: fromSteps(rough.heading - 1) }),
                      }
                    : null,
        };
    };

    return (bytes: Uint8Array): Snapshot => {
        const reader = createReader(bytes);
        const tick = reader.uint();
        const pace = reader.byte();
        const paused = pace === 0;
        const speed = paused ? 1 : pace / SPEED_STEPS;
        const ack = reader.uint();
        for (let left = reader.uint(); left > 0; left--) names.push(reader.text());

        const ownParts = reader.uint();
        const hasOwn = (ownParts & OWN) !== 0;
        // Otherwise it stays the same list, like in the world.
        if (ownParts & ENTITIES) {
            const entities = new Map(plainEntities.map((entity) => [entity.id, entity]));
            for (let left = reader.uint(); left > 0; left--) entities.delete(reader.uint());
            for (let left = reader.uint(); left > 0; left--) {
                const [id, kind] = [reader.uint(), nameAt(reader.uint())];
                const position = { x: reader.float(), y: reader.float() };
                const turn = reader.float();
                entities.set(id, { id, kind, position, ...(turn !== 0 && { turn }) });
            }
            plainEntities = [...entities.values()];
        }
        if (ownParts & DROPS) {
            const known = new Map(drops.map((drop) => [drop.id, drop]));
            for (let left = reader.uint(); left > 0; left--) known.delete(reader.uint());
            for (let left = reader.uint(); left > 0; left--) {
                const [itemId, kind, text] = [reader.uint(), reader.uint(), reader.text()];
                const unidentified = kind === 0 && { unidentified: { shape: text.split('/') } };
                const item = unidentified
                    ? { id: itemId, kind: UNKNOWN_KIND }
                    : { id: itemId, kind: nameAt(kind - 1), ...readRolls(text) };
                const position = { x: reader.float(), y: reader.float() };
                const from = { x: reader.float(), y: reader.float() };
                const droppedAt = reader.uint();
                const owner = reader.uint() - 1;
                const reserved = owner >= 0 && { owner, freeAt: reader.uint() };
                known.set(item.id, {
                    ...{ id: item.id, item, position, from, droppedAt },
                    ...reserved,
                    ...unidentified,
                });
            }
            drops = [...known.values()];
        }
        if (ownParts & TIES) ties = JSON.parse(reader.text()) as Tie[];
        if (ownParts & OWN_INVENTORY) {
            const text = reader.text();
            inventory = text ? (JSON.parse(text) as Inventory) : undefined;
        }
        if (ownParts & OWN_ACCOUNT) {
            const text = reader.text();
            account = text ? changeAccount(account, JSON.parse(text) as AccountChange) : undefined;
        }
        if (ownParts & OWN_ITEM_STATES) {
            const carried = new Map(
                (inventory ? getCarried(inventory) : []).map((it) => [it.id, it]),
            );
            for (let left = reader.uint(); left > 0; left--) {
                const [itemId, state] = [reader.uint(), JSON.parse(reader.text()) as ItemState];
                const item = carried.get(itemId);
                if (item) item.state = state;
            }
        }
        if (ownParts & OWN_ABLATION) {
            const text = reader.text();
            ablation = text ? (JSON.parse(text) as Actor['ablation']) : undefined;
        }
        if (ownParts & OWN_LABEL) label = reader.text();
        if (ownParts & OWN_WHO) who = readWho(reader.text());
        const mask = reader.uint();
        if (!hasOwn) exact = [];
        for (let index = 0; mask >> index; index++) {
            if (mask & (1 << index)) exact[index] = reader.float();
        }
        cooldowns = {};
        for (let left = reader.uint(); left > 0; left--) {
            const skill = nameAt(reader.uint());
            cooldowns[skill] = reader.float();
        }
        const buffs: Record<string, Actor['buffs'][string]> = {};
        for (let left = reader.uint(); left > 0; left--) {
            const name = nameAt(reader.uint());
            const [stacks, ticksLeft] = [reader.uint(), reader.float()];
            const source = reader.uint();
            const from = reader.byte() === 1 && { x: reader.float(), y: reader.float() };
            buffs[name] = { stacks, ticksLeft, source, ...(from && { from }) };
        }
        ownBuffs = buffs;

        for (let left = reader.uint(); left > 0; left--) known.delete(reader.uint());
        for (const [id, rough] of known) known.set(id, afterTicks(rough, tick - lastTick));
        lastTick = tick;

        let id = 0;
        for (let left = reader.uint(); left > 0; left--) {
            id += reader.uint();
            const parts = reader.uint();
            const rough = { ...(known.get(id) ?? UNKNOWN) };
            if (parts & KIND) rough.kind = reader.uint();
            if (parts & WHO) rough.who = reader.text();
            if (parts & POSITION) {
                rough.x += reader.int();
                rough.y += reader.int();
            }
            if (parts & FACING) rough.facing = reader.byte();
            if (parts & HEALTH) rough.health = reader.uint();
            if (parts & LABEL) rough.label = reader.text();
            if (parts & BUFFS) {
                const pairs: string[] = [];
                for (let left = reader.uint(); left > 0; left--)
                    pairs.push(`${reader.uint()}:${reader.uint()}`);
                rough.buffs = pairs.join();
            }
            if (parts & STAMINA) rough.stamina = reader.uint();
            if (parts & WORN) {
                const triples: string[] = [];
                for (let left = reader.uint(); left > 0; left--)
                    triples.push(`${reader.uint()}:${reader.uint()}:${reader.uint()}`);
                rough.worn = triples.join();
                rough.rolls = reader.text();
            }
            if (parts & BARRIER) rough.barrier = reader.uint();
            if (parts & EXPERIENCE) rough.experience = reader.float();
            if (parts & RIDES_ON) rough.ridesOn = reader.uint();
            if (parts & CARRIED_BY) rough.carriedBy = reader.uint();
            if (parts & ACTION) {
                rough.skill = reader.uint();
                const flags = rough.skill > 0 ? reader.byte() : 0;
                rough.executed = flags & 1;
                rough.turn = (flags >> 1) & 1;
                rough.elapsed = rough.skill > 0 ? reader.uint() : 0;
                rough.heading = flags & 4 ? reader.byte() + 1 : 0;
            }
            known.set(id, rough);
        }

        const events = reader.text();
        const others = [...known].map(([otherId, rough]) => fromRough(otherId, rough));
        return {
            tick,
            paused,
            ...(speed !== 1 && { speed }),
            ack,
            actors: hasOwn ? [fromExact(), ...others] : others,
            plainEntities,
            drops,
            ties,
            ...(account && { accounts: { [account.id]: account.has } }),
            events: events ? (JSON.parse(events) as TimedEvent[]) : [],
        };
    };
}
