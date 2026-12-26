import { isUnique } from '../sim/affixes.ts';
import type { Collection, Progress, Reward } from '../sim/collection.ts';
import { countCollected, findTiers, getOutfitGoals, listCollected } from '../sim/collection.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { getItemPictureUrl } from './itemPictures.ts';

// What the pages of the collection show, apart from how they are drawn.

/** Something in the collection. A unique that is missing says nothing of what it is, not even its kind. */
export type PieceView =
    | {
          type: 'known';
          kind: string;
          name: string;
          picture: string | undefined;
          isCollected: boolean;
          /** For a unique, what it gave. */
          gives: readonly Reward[];
      }
    | { type: 'secret'; hint: string; gives: readonly Reward[] };

export interface GoalView {
    label: string;
    gives: readonly Reward[];
    isReached: boolean;
}

export interface OutfitView {
    /** Tells it from the others, as in `CollectionDef.outfits`. */
    id: string;
    name: string;
    progress: Progress;
    goals: readonly GoalView[];
    pieces: readonly PieceView[];
    /** Of what it is made of, light enough to paint with. Undefined if nothing says. */
    hue: number | undefined;
}

export interface Section {
    /** Where what is in it drops. Undefined if that isn't for anyone to know. */
    label: string | undefined;
    outfits: readonly OutfitView[];
    pieces: readonly PieceView[];
}

export const PAGES = ['outfits', 'weapons', 'singles', 'uniques'] as const;
export type PageId = (typeof PAGES)[number];

const LABELS: Readonly<Record<PageId, string>> = {
    outfits: 'Outfits',
    weapons: 'Weapons',
    singles: 'Single pieces',
    uniques: 'Uniques',
};

export interface CollectionPage {
    id: PageId;
    label: string;
    progress: Progress;
    sections: readonly Section[];
}

/** Where something drops, in words. */
export function describeDrops(content: Pick<Content, 'collection'>, def: ItemDef): string {
    const range = findTiers(content, def);
    return range ? `Rifts ${range.from}–${range.to}` : 'Any rift';
}

/** Which page a kind is on. */
export function getPageOf(content: Content, kind: string): PageId {
    const def = getItemDef(content, kind);
    if (isUnique(def)) return 'uniques';
    const { outfits = {} } = content.collection ?? {};
    if (Object.values(outfits).some(({ kinds }) => kinds.includes(kind))) return 'outfits';
    return def.weapon ? 'weapons' : 'singles';
}

const toParts = (color: number) => [color >> 16, (color >> 8) & 255, color & 255];
const toColor = (parts: readonly number[]) =>
    parts.reduce((all, part) => all * 256 + Math.min(255, Math.round(part)), 0);

/** A colour between two, `share` of the way from one to the other. */
export function mixColors(from: number, to: number, share: number): number {
    const other = toParts(to);
    return toColor(toParts(from).map((part, at) => part + ((other[at] ?? 0) - part) * share));
}

/** The brightest part of a colour to paint with. */
const BRIGHT = 200;

/** The same colour, but light. Pieces are often nearly black. */
export function lighten(color: number): number {
    const parts = toParts(color);
    const factor = BRIGHT / Math.max(1, ...parts);
    return toColor(parts.map((part) => part * factor));
}

/** Puts things under where they drop: from the first rifts on, and then what drops in any. */
function group<T>(
    content: Content,
    things: readonly T[],
    toDef: (thing: T) => ItemDef,
): { label: string; things: T[] }[] {
    const order = (thing: T) => findTiers(content, toDef(thing))?.from ?? Infinity;
    const labels = new Map<string, T[]>();
    for (const thing of [...things].sort((a, b) =>
        order(a) === order(b) ? 0 : order(a) - order(b),
    )) {
        const label = describeDrops(content, toDef(thing));
        labels.set(label, [...(labels.get(label) ?? []), thing]);
    }
    return [...labels].map(([label, its]) => ({ label, things: its }));
}

/** Everything that there is to collect, and what of it someone has. */
export function describePages(content: Content, collection: Collection): CollectionPage[] {
    const toPiece = (kind: string, prefix = ''): PieceView => {
        const def = getItemDef(content, kind);
        const isCollected = collection.kinds.includes(kind);
        const gives = content.collection?.uniques[kind] ?? [];
        if (isUnique(def) && !isCollected)
            return { type: 'secret', hint: def.hint ?? 'Nobody knows', gives };
        return {
            ...{ type: 'known', kind, isCollected, gives },
            name: def.name.startsWith(prefix) ? def.name.slice(prefix.length) : def.name,
            picture: getItemPictureUrl(kind, def),
        };
    };
    const toOutfit = (id: string, name: string, kinds: readonly string[]): OutfitView => {
        const goals = getOutfitGoals(content, id, collection);
        const color = kinds.map((kind) => getItemDef(content, kind).wornModel?.color);
        const first = color.find((one) => one !== undefined);
        return {
            ...{ id, name, progress: countCollected(collection, kinds) },
            goals: goals
                ? [
                      { label: 'For one body', ...goals.body },
                      { label: 'All of it', ...goals.outfit },
                  ].map(({ label, gives, isReached }) => ({ label, gives, isReached }))
                : [],
            // The row says whose they are.
            pieces: kinds.map((kind) => toPiece(kind, `${name} `)),
            hue: first === undefined ? undefined : lighten(first),
        };
    };
    const outfits = Object.entries(content.collection?.outfits ?? {});
    const all = listCollected(content);
    const listSections = (id: PageId, kinds: readonly string[]): Section[] => {
        const toDef = (kind: string) => getItemDef(content, kind);
        if (id === 'outfits')
            return group(
                content,
                outfits,
                ([
                    ,
                    {
                        kinds: [first = ''],
                    },
                ]) => toDef(first),
            ).map(({ label, things }) => ({
                label,
                outfits: things.map(([name, outfit]) => toOutfit(name, outfit.name, outfit.kinds)),
                pieces: [],
            }));
        if (id === 'uniques')
            return [{ label: undefined, outfits: [], pieces: kinds.map((kind) => toPiece(kind)) }];
        return group(content, kinds, toDef).map(({ label, things }) => ({
            ...{ label, outfits: [], pieces: things.map((kind) => toPiece(kind)) },
        }));
    };
    return PAGES.map((id) => {
        const kinds = all.filter((kind) => getPageOf(content, kind) === id);
        return {
            ...{ id, label: LABELS[id], progress: countCollected(collection, kinds) },
            sections: listSections(id, kinds),
        };
    });
}
