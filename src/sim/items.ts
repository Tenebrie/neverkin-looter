import type { MementoDef } from './crafting.ts';
import type { WornState } from './affixes.ts';
import type { Content } from './content.ts';
import type { Reactions } from './moments.ts';
import type { WornModel } from './models.ts';
import type { BuffName } from './names.ts';
import { getPowerFactor } from './powerCurve.ts';
import type { DamageMix, DamageType, StatLine } from './stats.ts';
import type { ItemOutline } from './iconPath.ts';
import type { Theme } from './theme.ts';
import type { WeaponDef } from './weapons.ts';
import type { Vec2 } from './world.ts';

/**
 * One item. Plain data, always in exactly one place: on the ground, in a bag, worn, held while it is being
 * moved, or in the town in a locker or on a shelf.
 */
export interface Item {
    /** Never used for another item, and kept wherever it goes. */
    readonly id: number;
    /** Key into `Content.items`. */
    readonly kind: string;
    /**
     * What its affixes roll from, see `AffixDef.tiers`. Missing on items that never rolled, which are what
     * players start with. No shop pays for those.
     */
    readonly level?: number;
    /** What it rolled, kept as rolled, so that changing an affix's numbers changes no owned item. */
    readonly affixes?: readonly RolledAffix[];
    /** A name of its own, which rares and better get when they roll. */
    readonly name?: string;
    /** How many of them lie on top of each other, see `MementoDef.stack`. One, if missing. */
    readonly count?: number;
    /**
     * What its affixes remember, see `AffixDef.state`. The only part of an item that changes, and it
     * changes in place, so that the item stays the same object wherever it is.
     */
    state?: ItemState;
    /** What a save said about it that this version of the game doesn't know, kept for one that does. */
    readonly extra?: Readonly<Record<string, unknown>>;
}

/** One affix on an item, and the value it rolled. */
export interface RolledAffix {
    /** Key into `Content.affixes`. */
    readonly id: string;
    readonly value: number;
}

/** A value that JSON can hold, and so the world can save and send. */
export type PlainValue =
    | number
    | string
    | boolean
    | null
    | readonly PlainValue[]
    | { readonly [key: string]: PlainValue };

/** What one affix remembers. */
export type AffixState = { readonly [key: string]: PlainValue };

/** Everything an item's affixes remember, by affix id. */
export interface ItemState {
    /** Grows with every change, so that whatever goes by it can tell. */
    readonly version: number;
    readonly affixes: Readonly<Record<string, AffixState>>;
}

/**
 * What a picture was drawn from. The same number gives another picture on the user's PC than on the Mac, so
 * those drawn there say so: `6` on the Mac, `{ pc: 6 }` on the PC.
 */
export type PictureSeed = number | { pc: number };

/** Everything about a kind of item. */
export interface ItemDef {
    // What players see.
    name: string;
    icon: ItemOutline;
    /** What it looks like on whoever wears it. */
    wornModel?: WornModel;
    /** What it does beyond its stats, for its tooltip. */
    effect?: string;
    /** A line of its story, last in its tooltip. Base items of outfits have none: they are plain. */
    flavor?: string;
    /** What a unique says of itself while someone's collection lacks it, without giving it away. */
    hint?: string;
    /** The colours of what it sets off, if not those of the damage type. */
    theme?: Theme;
    /**
     * Its picture. `alt` describes what it shows, as HTML's alt attribute does, for whoever can't
     * see it: the object alone and whole, in full sentences, and nothing about how it is drawn.
     * `npm run images` draws it from that, in a style of its own.
     *
     * With a `style` and `seed`, the picture drawn so is kept in the repo and shown in place of the
     * icon: `npm run images -- --keep` copies it there. `size` is the long side it was drawn at, if
     * not the tool's default. Together they draw the same picture again, on the computer that the seed names.
     *
     * `look` is what the outfit it belongs to looks like, which goes before `alt` when it is drawn,
     * so that the pieces of an outfit match.
     */
    image?: { alt: string; look?: string; style?: string; seed?: PictureSeed; size?: number };

    // The rules.
    /**
     * Which slots take it, as in `SlotDef.takes`, or several kinds if it fits more than one. None, for what
     * isn't worn.
     */
    wornOn: string | readonly string[];
    /** How many slots of that kind it fills at once, such as both hands. 1 if missing. */
    fills?: number;
    /** Makes it a unique without an effect of its own. What has one is unique anyway, see `isUnique`. */
    unique?: true;
    /** The cells it covers in a bag, as rows of `#` for covered and `.` for free. */
    shape: readonly string[];
    /** Makes it something to use on other items. */
    memento?: MementoDef;
    /** What it adds to whoever wears it. */
    stats?: StatLine;
    /** Makes it a weapon, which skills can use. */
    weapon?: WeaponDef;
    /** What else it is, for skills and affixes to ask for, see `getItemTags`. By `Content.itemTags`. */
    tags?: readonly string[];
    /**
     * What it aligns its wearer with: 0.3 fire makes 30% of what they deal fire. Those of all items
     * add up, see `getDamageMix`.
     */
    types?: DamageMix;
    /**
     * What a weapon deals as far as nothing else aligns its wearer: physical for a blade, kinetic for
     * what shoots. It only fills up to 100%.
     */
    weakType?: DamageType;
    /** What it does when something happens to its wearer, see `Reactions`. */
    react?: Reactions;
    /** Someone can ride on its wearer. */
    seat?: SeatDef;
    /** Whoever wears it or has it in their bag can sell things to it, wherever they are. */
    buys?: BuyerDef;
    /** What its wearer is as long as they wear it, as a key into `Content.forms`. It has to have a place there. */
    turnsInto?: string;
    /** What it needs of what is worn for `react` to do anything, as `AffixDef.needs`. */
    needs?(worn: WornState): boolean;
    /** Buffs it gives its wearer that go as soon as it does nothing any more, as `AffixDef.ownBuffs`. */
    ownBuffs?: readonly BuffName[];
    /**
     * Affixes that it always has, by id, wherever else they roll. They count towards its rarity, which is at least what they make of it, and
     * no memento changes them.
     */
    inherent?: readonly string[];
    /** The outfit that it is a piece of, by name, such as `Welder’s`. Every base of that outfit has the same. */
    outfit?: string;
    /**
     * What it does while its wearer has enough of its outfit on, as a key into `Content.implicits`, and how much, at the level
     * from which it drops. A flat amount grows with the item level from there, and anything else stays the same. Ask `getImplicit`.
     */
    implicit?: RolledAffix & { readonly isFlat?: boolean };
    /**
     * How often monsters drop it, as a weight next to those of the other kinds that drop, see
     * `LootTable`: a unique among uniques, see `isUnique`, and anything else among the rest. Never,
     * if missing.
     */
    drop?: number;
    /** The item levels at which it drops, where others take its place at the rest. All, if missing. */
    dropLevels?: { from: number; to?: number };
}

/** Lets an ally ride on the back of whoever wears it, see `riding.ts`. */
export interface SeatDef {
    /** Whom it fits, by their body. */
    readonly fits: readonly string[];
    /** The buff that they have meanwhile. */
    readonly gives: BuffName;
}

/** How an item buys things, see `sellToItem`. It never sells anything back. */
export interface BuyerDef {
    /** The share it pays of what the thing is worth in a shop. */
    readonly share: number;
    /** What it does for that price, before it, such as `Fences for`. */
    readonly action: string;
}

/** How often this kind of item drops at an item level, as a weight, see `ItemDef.drop`. */
export function getDropWeight(
    { drop = 0, dropLevels }: Pick<ItemDef, 'drop' | 'dropLevels'>,
    level: number,
): number {
    const { from = 1, to = Infinity } = dropLevels ?? {};
    return level >= from && level <= to ? drop : 0;
}

/** The implicit of an item and what it comes to at the item's level, in whole numbers as affixes do. The lowest it can have, without one. */
export function getImplicit(
    content: Pick<Content, 'items'>,
    { kind, level }: Pick<Item, 'kind' | 'level'>,
): RolledAffix | undefined {
    const { implicit, dropLevels: { from } = { from: 1 } } = getItemDef(content, kind);
    if (!implicit?.isFlat) return implicit;
    const grown = getPowerFactor(Math.max(from, level ?? from)) / getPowerFactor(from);
    return { id: implicit.id, value: Math.max(1, Math.round(implicit.value * grown)) };
}

/** How many levels before a base drops one can wear it already. */
const EARLY = 2;

/** The level that someone needs to put on an item of this kind, from where it drops. 1 for what anyone can wear. */
export const getRequiredLevel = ({ dropLevels }: Pick<ItemDef, 'dropLevels'>): number =>
    Math.max(1, (dropLevels?.from ?? 1) - EARLY);

/** A place on a body where something can be worn. */
export interface SlotDef {
    /** Unique within its body. */
    name: string;
    /** The place on the body, as players see it, such as `Hands`. */
    label: string;
    /**
     * What players call an item that fits this slot and others like it, rather than by their labels:
     * one that fills one of them, one that fills two, and so on.
     */
    itemNames?: readonly string[];
    /** What it takes, as in `ItemDef.wornOn`. Several slots can take the same. */
    takes: string;
    /**
     * A kind of item that is part of the body and always in this slot, as a key into `Content.items`. Nothing takes it
     * off or goes in its place, see `growItems`.
     */
    grows?: string;
    /**
     * A kind of item it typically takes, whose picture's outline shows in it while it is empty, so
     * that it reads as what goes there.
     */
    silhouette?: string;
    /**
     * Where it is drawn on the body's picture, and how large, in bag cells. At least as large as
     * anything it takes, as it lies in the bag or turned, so that what is worn shows at its bag size.
     * Only something absurdly large may stick out a little.
     */
    at: Vec2;
    size: { width: number; height: number };
}

/** The shape of someone who wears things. It decides what they can wear, and how many. */
export interface BodyDef {
    slots: readonly SlotDef[];
    /**
     * The picture of its slots, in bag cells. The inventory is as tall as the tallest body's, and
     * centres shorter ones.
     */
    size: { width: number; height: number };
}

/** Whether a slot takes it. */
export const fitsSlot = ({ wornOn }: Pick<ItemDef, 'wornOn'>, { takes }: Pick<SlotDef, 'takes'>) =>
    typeof wornOn === 'string' ? wornOn === takes : wornOn.includes(takes);

export function getItemDef(content: Pick<Content, 'items'>, kind: string): ItemDef {
    const def = content.items?.[kind];
    if (!def) throw new Error(`Unknown item kind: ${kind}`);
    return def;
}

export type Cell = readonly [x: number, y: number];

/** Quarter turns clockwise. */
export type Turns = 0 | 1 | 2 | 3;

const cellsCache = new Map<string, Cell[]>();

/** The cells a shape covers, turned clockwise, with the top left of its box at 0, 0. */
export function getCells(shape: readonly string[], turns: Turns = 0): readonly Cell[] {
    const key = `${shape.join('/')}@${turns}`;
    const known = cellsCache.get(key);
    if (known) return known;
    const height = shape.length;
    let cells: Cell[] = shape.flatMap((row, y) =>
        [...row].flatMap((cell, x): Cell[] => (cell === '#' ? [[x, y]] : [])),
    );
    let rows = height;
    for (let turn = 0; turn < turns; turn++) {
        cells = cells.map(([x, y]): Cell => [rows - 1 - y, x]);
        rows = getSize(cells).height;
    }
    cellsCache.set(key, cells);
    return cells;
}

/** The box around some cells that start at 0, 0. */
export function getSize(cells: readonly Cell[]): { width: number; height: number } {
    return {
        width: Math.max(0, ...cells.map(([x]) => x + 1)),
        height: Math.max(0, ...cells.map(([, y]) => y + 1)),
    };
}

/**
 * How an item lies in a slot: as it does unturned in the bag, or else a quarter turn clockwise if
 * only that fits. Something huge fits neither way, and then sticks out over the edges as little as it can.
 */
export function getTurnsInSlot(
    { shape }: Pick<ItemDef, 'shape'>,
    { size }: Pick<SlotDef, 'size'>,
): Turns {
    const { width, height } = getSize(getCells(shape));
    const getExcess = (wide: number, tall: number) =>
        Math.max(0, wide - size.width) + Math.max(0, tall - size.height);
    return getExcess(width, height) <= getExcess(height, width) ? 0 : 1;
}
