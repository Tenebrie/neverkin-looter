import type { Vec2 } from './world.ts';
import type { Content } from './content.ts';
import type { BodyDef, Cell, Item, ItemDef, SlotDef, Turns } from './items.ts';
import { fitsSlot, getCells, getItemDef, getRequiredLevel } from './items.ts';
import { getCount, pour, pourOnAll } from './stacks.ts';

/** The size of every bag, in cells. */
export const BAG = { width: 12, height: 6 };

/**
 * Where items lie in cells, and how many cells there are. Lockers and the shelves of shops are in the town,
 * see `accounts.ts`.
 */
export const STORAGES = {
    bag: BAG,
    locker: { width: 12, height: 12 },
    shelf: { width: 12, height: 12 },
} as const;
export type Storage = keyof typeof STORAGES;

/** Where an item lies in a bag, in a locker or on a shelf: the top left of its box, after it is turned. */
export interface BagSpot {
    x: number;
    y: number;
    turns: Turns;
}

export interface BagItem extends BagSpot {
    item: Item;
}

/** What someone carries. Replaced, never changed. */
export interface Inventory {
    bag: readonly BagItem[];
    /** By slot name. Something that fills several slots is under each of them. */
    worn: Readonly<Record<string, Item>>;
    /** Picked up and on its way somewhere else. Others don't hear about it. */
    held?: Item;
    /**
     * What grows on their own body, by slot, while they are something else, see `SlotDef.grows`. It does nothing until
     * they are themselves again.
     */
    dormant?: Readonly<Record<string, Item>>;
}

/** What puts something held in its place. */
export type ByHand =
    /**
     * Puts what is held there. If one item is in the way, that is held instead, unless they stack: then what is
     * held goes on top, and what there is no room for stays in hand.
     */
    | { type: 'put'; into: Exclude<Storage, 'shelf'>; spot: BagSpot }
    /** Wears what is held. Whatever was in the way is held instead. */
    | { type: 'wear'; slot: string };

/** What a player does with their items. Done in the order given, one at a time. */
export type ItemAction =
    | ByHand
    /**
     * Picks up something from the ground: into the hand if asked to, or else into the bag. Without
     * room there, it falls back to where it lay.
     */
    | { type: 'pickUp'; drop: number; toHand?: boolean }
    /** Picks up something from the bag, the body or the locker, by its id. */
    | { type: 'take'; item: number }
    /** Moves something from the bag to the locker or back, to wherever there is room. */
    | { type: 'move'; item: number }
    /** Wears something from the bag, where it fits. What it replaces goes in the bag. */
    | { type: 'equip'; item: number }
    /** Puts something that is worn in the bag. */
    | { type: 'unequip'; slot: string }
    /** Tosses what is held on the ground, towards a spot. */
    | { type: 'drop'; towards: Readonly<Vec2> }
    /** Puts what is held where there is room: in the bag, or else in the locker, or else on the ground. */
    | { type: 'stow' }
    /** Sells something from the bag or the hand to a shop, a key of `TradeTable.shops`. */
    | { type: 'sell'; item: number; shop: string }
    /** Sells something from the bag or the hand to an item that buys things, worn or in the bag, by its id, see `ItemDef.buys`. */
    | { type: 'sellTo'; item: number; buyer: number }
    /**
     * Buys something from the shelf of a shop, or back. It goes where there is room in the bag, or where
     * the player puts it or wears it by hand.
     */
    | { type: 'buy'; item: number; shop: string; to: 'bag' | ByHand }
    /** Hands in something from the bag for the collection, which uses it up. */
    | { type: 'handIn'; item: number }
    /** Uses a memento from the bag up on another item, in the bag or worn, or on one of its affixes. */
    | { type: 'craft'; tool: number; item: number; affix: string | null };

export const EMPTY_INVENTORY: Inventory = { bag: [], worn: {} };

const getShape = (content: Pick<Content, 'items'>, item: Item) =>
    getItemDef(content, item.kind).shape;

/** The bag cells that a shape covers, if it lies there. */
const coverCells = (shape: readonly string[], spot: BagSpot): Cell[] =>
    getCells(shape, spot.turns).map(([x, y]) => [spot.x + x, spot.y + y]);

/** Bags are replaced, never changed. */
const filledCache = new WeakMap<Inventory['bag'], number>();

/** The part of a bag's cells that something lies in, from 0 to 1. */
export function getBagFilled(
    content: Pick<Content, 'items'>,
    { bag }: Pick<Inventory, 'bag'> = EMPTY_INVENTORY,
): number {
    const known = filledCache.get(bag);
    if (known !== undefined) return known;
    const cells = bag.reduce((sum, { item }) => sum + getCells(getShape(content, item)).length, 0);
    const filled = cells / (BAG.width * BAG.height);
    filledCache.set(bag, filled);
    return filled;
}

/** The bag cells that something covers, if it lies there. */
export function getCoveredCells(content: Content, item: Item, spot: BagSpot): Cell[] {
    return coverCells(getShape(content, item), spot);
}

/** What would be in the way of something of this shape, as `findInTheWay` says. */
function findInTheWayOf(
    content: Content,
    storage: Storage,
    placed: readonly BagItem[],
    shape: readonly string[],
    spot: BagSpot,
): BagItem[] | undefined {
    const cells = coverCells(shape, spot);
    const { width, height } = STORAGES[storage];
    const isOut = ([x, y]: Cell) => x < 0 || y < 0 || x >= width || y >= height;
    if (cells.some(isOut)) return undefined;
    const covered = new Set(cells.map(([x, y]) => y * width + x));
    return placed.filter((other) =>
        getCoveredCells(content, other.item, other).some(([x, y]) => covered.has(y * width + x)),
    );
}

/**
 * What would be in the way of putting something at this spot of a bag or locker, in which `placed` lies,
 * or undefined if it doesn't fit in there at all.
 */
export function findInTheWay(
    content: Content,
    storage: Storage,
    placed: readonly BagItem[],
    item: Item,
    spot: BagSpot,
): BagItem[] | undefined {
    return findInTheWayOf(content, storage, placed, getShape(content, item), spot);
}

/**
 * The first spot that is free for something of this shape, row by row, preferring the way it is
 * drawn.
 */
export function findRoomFor(
    content: Content,
    storage: Storage,
    placed: readonly BagItem[],
    shape: readonly string[],
): BagSpot | undefined {
    const { width, height } = STORAGES[storage];
    for (const turns of [0, 1, 2, 3] as const) {
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const spot = { x, y, turns };
                if (findInTheWayOf(content, storage, placed, shape, spot)?.length === 0)
                    return spot;
            }
        }
    }
    return undefined;
}

/** The first spot that is free, row by row, preferring the way it is drawn. */
export const findRoom = (
    content: Content,
    storage: Storage,
    placed: readonly BagItem[],
    item: Item,
) => findRoomFor(content, storage, placed, getShape(content, item));

/**
 * What lies there with something more: on top of others that it stacks with, and the rest in the first free
 * spot. Undefined if there isn't room for all of it.
 */
export function addTo(
    content: Content,
    storage: Storage,
    before: readonly BagItem[],
    item: Item,
): readonly BagItem[] | undefined {
    const { placed, left } = pourOnAll(content, item, before);
    if (!left) return placed;
    const spot = findRoom(content, storage, placed, left);
    return spot && [...placed, { item: left, ...spot }];
}

/** The same with the bag. */
export function addToBag(
    content: Content,
    inventory: Inventory,
    item: Item,
): Inventory | undefined {
    const bag = addTo(content, 'bag', inventory.bag, item);
    return bag && { ...inventory, bag };
}

/** What lies there and what is held after putting that down, see `ByHand`. */
function putDown(
    content: Content,
    storage: Storage,
    before: readonly BagItem[],
    held: Item,
    spot: BagSpot,
): { placed: readonly BagItem[]; held?: Item } | undefined {
    const inTheWay = findInTheWay(content, storage, before, held, spot);
    if (!inTheWay || inTheWay.length > 1) return undefined;
    const [other] = inTheWay;
    if (!other) return { placed: [...before, { item: held, ...spot }] };
    const { onto, left } = pour(content, held, other.item);
    if (left && getCount(left) === getCount(held))
        return {
            placed: [...before.filter((one) => one !== other), { item: held, ...spot }],
            held: other.item,
        };
    return {
        placed: before.map((one) => (one === other ? { ...one, item: onto } : one)),
        ...(left && { held: left }),
    };
}

/** The same, with nothing held. */
const withoutHeld = (inventory: Inventory): Inventory => {
    const rest = { ...inventory };
    delete rest.held;
    return rest;
};

const removeFromBag = (inventory: Inventory, id: number): Inventory => ({
    ...inventory,
    bag: inventory.bag.filter(({ item }) => item.id !== id),
});

const takeOff = (inventory: Inventory, id: number): Inventory => ({
    ...inventory,
    worn: Object.fromEntries(Object.entries(inventory.worn).filter(([, item]) => item.id !== id)),
});

/** Everything worn, each once. */
export function getWornItems(inventory: Inventory): Item[] {
    const seen = new Set<number>();
    return Object.values(inventory.worn).filter(({ id }) => !seen.has(id) && !!seen.add(id));
}

/** Whether something can be put on there. Where something grows, nothing can. */
const canTake = (def: ItemDef, slot: SlotDef): boolean =>
    slot.grows === undefined && fitsSlot(def, slot);

/**
 * The slots something would fill if worn in this one: that slot, and if it fills more, the others
 * that take it too, the empty ones first. Undefined if it can't be worn there, as where something grows.
 */
export function getSlotsFor(
    content: Content,
    body: BodyDef,
    inventory: Inventory,
    item: Item,
    slotName: string,
): SlotDef[] | undefined {
    const def = getItemDef(content, item.kind);
    const { fills = 1 } = def;
    const slot = body.slots.find(({ name }) => name === slotName);
    if (!slot || !canTake(def, slot)) return undefined;
    const others = body.slots
        .filter((other) => other !== slot && canTake(def, other))
        .sort((a, b) => Number(a.name in inventory.worn) - Number(b.name in inventory.worn));
    const slots = [slot, ...others.slice(0, fills - 1)];
    return slots.length === fills ? slots : undefined;
}

/**
 * Wears something that is in neither the bag nor the hand. Returns what it replaced, the one in the
 * slot first, or undefined if it can't be worn there.
 */
function wearIn(
    content: Content,
    body: BodyDef,
    inventory: Inventory,
    item: Item,
    slotName: string,
): { inventory: Inventory; replaced: Item[] } | undefined {
    const slots = getSlotsFor(content, body, inventory, item, slotName);
    if (!slots) return undefined;
    const replaced: Item[] = [];
    for (const { name } of slots) {
        const old = inventory.worn[name];
        if (old && !replaced.some(({ id }) => id === old.id)) replaced.push(old);
    }
    let changed = inventory;
    for (const { id } of replaced) changed = takeOff(changed, id);
    const worn = { ...changed.worn };
    for (const { name } of slots) worn[name] = item;
    return { inventory: { ...changed, worn }, replaced };
}

/** Whoever puts something on. */
export interface Wearer {
    body: BodyDef;
    /** See `getRequiredLevel`. */
    level: number;
}

/** Whether someone of this level may put it on. What they wear already stays, whatever their level is. */
export const isHighEnough = (
    content: Pick<Content, 'items'>,
    level: number,
    { kind }: Pick<Item, 'kind'>,
): boolean => level >= getRequiredLevel(getItemDef(content, kind));

/** As `wearIn`, for something that isn't worn yet, which takes the level for it. */
const putOn = (
    content: Content,
    { body, level }: Wearer,
    inventory: Inventory,
    item: Item,
    slotName: string,
) =>
    isHighEnough(content, level, item)
        ? wearIn(content, body, inventory, item, slotName)
        : undefined;

/** Where something from the bag is best worn: the first slot it fills with nothing in the way. */
function chooseSlot(
    content: Content,
    body: BodyDef,
    inventory: Inventory,
    item: Item,
): string | undefined {
    const fitting = body.slots.flatMap(
        ({ name }) => getSlotsFor(content, body, inventory, item, name) ?? [],
    );
    const isFree = (slot: SlotDef) =>
        getSlotsFor(content, body, inventory, item, slot.name)?.every(
            ({ name }) => !(name in inventory.worn),
        );
    return (fitting.find(isFree) ?? fitting[0])?.name;
}

/**
 * Wears something from the ground if nothing is worn where it goes, or returns undefined. A weapon
 * only goes in empty hands, as a second one changes how the first attacks. Nobody turns into something else
 * by picking something up.
 */
export function wearIfFree(
    content: Content,
    wearer: Wearer,
    inventory: Inventory,
    item: Item,
): Inventory | undefined {
    const isWeapon = ({ kind }: Item) => getItemDef(content, kind).weapon !== undefined;
    if (isWeapon(item) && getWornItems(inventory).some(isWeapon)) return undefined;
    if (getItemDef(content, item.kind).turnsInto !== undefined) return undefined;
    const slot = chooseSlot(content, wearer.body, inventory, item);
    const result = slot && putOn(content, wearer, inventory, item, slot);
    return result && result.replaced.length === 0 ? result.inventory : undefined;
}

/**
 * The inventory after an action that stays within it, or undefined if the action isn't possible.
 * Picking up and dropping also involve the ground, see `createLoot`, others the locker, see
 * `changeLocker`, buying and selling a shop, see `trade`, or an item, see `sellToItem`, handing in the tailor, see `handIn`, and crafting chance, see `craft`.
 */
export function changeInventory(
    content: Content,
    wearer: Wearer,
    inventory: Inventory,
    action: Exclude<
        ItemAction,
        { type: 'pickUp' | 'drop' | 'move' | 'sell' | 'sellTo' | 'buy' | 'craft' }
    >,
): Inventory | undefined {
    const { held } = inventory;
    /** What grows on them stays where it is. */
    const isFixed = ({ id }: Item) =>
        wearer.body.slots.some(
            ({ name, grows }) => grows !== undefined && inventory.worn[name]?.id === id,
        );
    if (action.type === 'take') {
        if (held) return undefined;
        const inBag = inventory.bag.find(({ item }) => item.id === action.item);
        const worn = getWornItems(inventory).find(({ id }) => id === action.item);
        if (inBag) return { ...removeFromBag(inventory, action.item), held: inBag.item };
        if (worn && !isFixed(worn)) return { ...takeOff(inventory, action.item), held: worn };
        return undefined;
    }
    if (action.type === 'put') {
        if (!held || action.into !== 'bag') return undefined;
        const put = putDown(content, 'bag', inventory.bag, held, action.spot);
        return (
            put && {
                ...withoutHeld(inventory),
                bag: put.placed,
                ...(put.held && { held: put.held }),
            }
        );
    }
    if (action.type === 'wear') {
        if (!held) return undefined;
        const rest = withoutHeld(inventory);
        const result = putOn(content, wearer, rest, held, action.slot);
        if (!result) return undefined;
        const [first, ...others] = result.replaced;
        let changed: Inventory | undefined = first
            ? { ...result.inventory, held: first }
            : result.inventory;
        for (const other of others) changed = changed && addToBag(content, changed, other);
        return changed;
    }
    if (action.type === 'equip') {
        const inBag = inventory.bag.find(({ item }) => item.id === action.item);
        if (!inBag) return undefined;
        const without = removeFromBag(inventory, action.item);
        const slot = chooseSlot(content, wearer.body, without, inBag.item);
        const result = slot && putOn(content, wearer, without, inBag.item, slot);
        if (!result) return undefined;
        let changed: Inventory | undefined = result.inventory;
        // The first one goes where the new one was, if it fits there.
        const [first, ...others] = result.replaced;
        if (first) {
            const inTheWay = findInTheWay(content, 'bag', changed.bag, first, inBag);
            changed =
                inTheWay?.length === 0
                    ? { ...changed, bag: [...changed.bag, { ...inBag, item: first }] }
                    : addToBag(content, changed, first);
        }
        for (const other of others) changed = changed && addToBag(content, changed, other);
        return changed;
    }
    if (action.type === 'unequip') {
        // The name comes from a player, and every object has some properties that aren't slots.
        const worn = Object.hasOwn(inventory.worn, action.slot)
            ? inventory.worn[action.slot]
            : undefined;
        if (!worn || isFixed(worn)) return undefined;
        return addToBag(content, takeOff(inventory, worn.id), worn);
    }
    // Stowing: whatever can't go in the bag is for the caller to drop.
    if (!held) return undefined;
    const rest = withoutHeld(inventory);
    return addToBag(content, rest, held);
}

/** What someone carries, and what is in their locker. */
export interface Belongings {
    inventory: Inventory;
    locker: readonly BagItem[];
}

/**
 * Both after an action between them, or undefined if the action isn't possible or doesn't involve the
 * locker. Whatever leaves one is in the other, so that nothing is ever lost or there twice.
 */
export function changeLocker(
    content: Content,
    { inventory, locker }: Belongings,
    action: ItemAction,
): Belongings | undefined {
    const { held } = inventory;
    if (action.type === 'stow') {
        const stored = held && addTo(content, 'locker', locker, held);
        return stored && { inventory: withoutHeld(inventory), locker: stored };
    }
    if (action.type === 'put') {
        if (!held || action.into !== 'locker') return undefined;
        const put = putDown(content, 'locker', locker, held, action.spot);
        return (
            put && {
                inventory: { ...withoutHeld(inventory), ...(put.held && { held: put.held }) },
                locker: put.placed,
            }
        );
    }
    if (action.type !== 'take' && action.type !== 'move') return undefined;
    const isIt = ({ item }: BagItem) => item.id === action.item;
    const stored = locker.find(isIt);
    if (stored) {
        const changed =
            action.type === 'move'
                ? addToBag(content, inventory, stored.item)
                : held
                  ? undefined
                  : { ...inventory, held: stored.item };
        return changed && { inventory: changed, locker: locker.filter((one) => one !== stored) };
    }
    const carried = inventory.bag.find(isIt);
    if (!carried || action.type !== 'move') return undefined;
    const added = addTo(content, 'locker', locker, carried.item);
    return added && { inventory: removeFromBag(inventory, action.item), locker: added };
}

/** Takes off whatever this body has no place for, which is in `shed`. What grows on them has to be hidden first, see `hideGrown`. */
export function shedUnfit(
    content: Content,
    { slots }: Pick<BodyDef, 'slots'>,
    inventory: Inventory,
): { inventory: Inventory; shed: Item[] } {
    const fits = (slotName: string, { kind }: Item) => {
        const slot = slots.find(({ name }) => name === slotName);
        return slot !== undefined && canTake(getItemDef(content, kind), slot);
    };
    // Something for two hands needs both of them.
    const unfit = new Set(
        Object.entries(inventory.worn).flatMap(([slot, item]) => (fits(slot, item) ? [] : item.id)),
    );
    if (unfit.size === 0) return { inventory, shed: [] };
    const shed = getWornItems(inventory).filter(({ id }) => unfit.has(id));
    let left = inventory;
    for (const id of unfit) left = takeOff(left, id);
    return { inventory: left, shed };
}

/** Fits what someone carries to a new body, once what grew on the last is hidden, see `hideGrown`. Returns what no longer fits anywhere. */
export function fitToBody(
    content: Content,
    body: BodyDef,
    inventory: Inventory,
): { inventory: Inventory; left: Item[] } {
    const { held, ...rest } = inventory;
    let fitted: Inventory = { ...rest, worn: {} };
    const left: Item[] = [];
    const items = [...(held ? [held] : []), ...getWornItems(inventory)];
    for (const item of items) {
        const wasIn = Object.keys(inventory.worn).find((slot) => inventory.worn[slot] === item);
        const worn =
            wasIn !== undefined &&
            (getSlotsFor(content, body, fitted, item, wasIn)?.every(
                ({ name }) => !(name in fitted.worn),
            ) ??
                false)
                ? wearIn(content, body, fitted, item, wasIn)?.inventory
                : undefined;
        const changed = worn ?? addToBag(content, fitted, item);
        if (changed) fitted = changed;
        else left.push(item);
    }
    return { inventory: fitted, left };
}

/**
 * Wears new items of these kinds, each in the first free slots that take it, unless one of the kind
 * is already carried. So a class gets what it starts with only once.
 */
export function dress(
    content: Content,
    body: BodyDef,
    inventory: Inventory,
    kinds: readonly string[],
    createId: () => number,
): Inventory {
    let dressed = inventory;
    const carried = new Set(
        [...dressed.bag.map(({ item }) => item), ...getWornItems(dressed), dressed.held].map(
            (item) => item?.kind,
        ),
    );
    for (const kind of kinds) {
        if (carried.has(kind)) continue;
        const def = getItemDef(content, kind);
        const isFree = ({ name }: SlotDef) => !(name in dressed.worn);
        const first = body.slots.find((slot) => fitsSlot(def, slot) && isFree(slot));
        if (!first) continue;
        const item = { id: createId(), kind };
        const slots = getSlotsFor(content, body, dressed, item, first.name);
        // Something for two hands needs both of them free.
        if (!slots?.every(isFree)) continue;
        const worn = Object.fromEntries(slots.map(({ name }) => [name, item]));
        dressed = { ...dressed, worn: { ...dressed.worn, ...worn } };
    }
    return dressed;
}
