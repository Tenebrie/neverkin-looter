import type { Account } from './accounts.ts';
import { getAccountInReach } from './accounts.ts';
import { getRarity, isUnique, RARITIES } from './affixes.ts';
import type { Rarity } from './affixes.ts';
import type { Content } from './content.ts';
import type { Inventory } from './inventory.ts';
import type { Item, ItemDef } from './items.ts';
import { fitsSlot, getDropWeight } from './items.ts';
import type { Actor, World } from './world.ts';

// Every kind of item to wear that a person has handed in, which is a long list to fill. Handing one in uses
// it up. Clients run the same rules to see the result at once. The rewards live in content.

/** What handing in gives. Never stats, or collecting would be a duty. Another kind of reward is another `type`. */
export interface Reward {
    readonly type: 'scrap';
    readonly amount: number;
}

/** Some levels of rifts, both ends included. */
export interface LevelRange {
    readonly from: number;
    readonly to: number;
}

/** Rifts whose drops are collected together, and are opened as one. */
export interface CollectionTier extends LevelRange {
    /** For all pieces of an outfit of this tier that one body can wear, whichever body is the first. */
    readonly body: readonly Reward[];
    /** For all pieces of it. */
    readonly outfit: readonly Reward[];
}

export interface CollectionDef {
    /** From the lowest. Together they are all levels that there are. */
    readonly tiers: readonly CollectionTier[];
    /** Pieces that belong together, by a name to tell them apart. */
    readonly outfits: Readonly<
        Record<string, { readonly name: string; readonly kinds: readonly string[] }>
    >;
    /** For anything else than a unique, by the level of the one that is handed in. */
    readonly piece: (level: number) => readonly Reward[];
    /** For each unique, by its kind. */
    readonly uniques: Readonly<Record<string, readonly Reward[]>>;
}

/** What someone has collected. Replaced, never changed. */
export interface Collection {
    /** The kinds they have handed in. Also those that this version of the game doesn't know. */
    readonly kinds: readonly string[];
    /** The goals that they had the reward for, see `listGoals`. */
    readonly rewarded: readonly string[];
}

export const EMPTY_COLLECTION: Collection = { kinds: [], rewarded: [] };

type Collected = Pick<Content, 'items' | 'collection' | 'bodies'>;

/** Whether there is a place for this kind in the collection: whatever drops, and can be worn. */
export const isCollected = (
    { items, collection }: Pick<Content, 'items' | 'collection'>,
    kind: string,
): boolean => {
    const def = items?.[kind];
    return collection !== undefined && def !== undefined && !def.memento && (def.drop ?? 0) > 0;
};

/** Every kind that there is a place for, in the order of the content. */
export const listCollected = (content: Pick<Content, 'items' | 'collection'>): string[] =>
    Object.keys(content.items ?? {}).filter((kind) => isCollected(content, kind));

/** Whether someone could still hand in one of this kind. */
export const isMissing = (
    content: Pick<Content, 'items' | 'collection'>,
    { kinds }: Pick<Collection, 'kinds'>,
    kind: string,
): boolean => isCollected(content, kind) && !kinds.includes(kind);

const dropsIn = (def: ItemDef, { from, to }: LevelRange): boolean =>
    Array.from({ length: to - from + 1 }, (_, index) => from + index).some(
        (level) => getDropWeight(def, level) > 0,
    );

/** The rifts that something drops in, or undefined if any does. */
export function findTiers(
    { collection }: Pick<Content, 'collection'>,
    def: ItemDef,
): LevelRange | undefined {
    const tiers = collection?.tiers ?? [];
    const its = tiers.filter((tier) => dropsIn(def, tier));
    const [first, last] = [its[0], its.at(-1)];
    if (!first || !last || its.length === tiers.length) return undefined;
    return { from: first.from, to: last.to };
}

/** The kinds that count for a tier: what drops there first. Uniques count for none, as they have rewards of their own. */
const listOfTier = (content: Collected, tier: LevelRange): string[] => {
    const { items = {}, collection } = content;
    return listCollected(content).filter((kind) => {
        const def = items[kind];
        if (!def || isUnique(def)) return false;
        const first = collection?.tiers.find((one) => dropsIn(def, one));
        return first?.from === tier.from;
    });
};

export interface Progress {
    have: number;
    all: number;
}

export const countCollected = (
    { kinds }: Pick<Collection, 'kinds'>,
    wanted: readonly string[],
): Progress => ({
    have: wanted.filter((kind) => kinds.includes(kind)).length,
    all: wanted.length,
});

/** How much of what counts for a tier someone has. */
export const getTierProgress = (
    content: Collected,
    collection: Pick<Collection, 'kinds'>,
    tier: LevelRange,
): Progress => countCollected(collection, listOfTier(content, tier));

/** Something that is rewarded once. */
export interface Goal {
    /** Tells it from the others, also in saves. */
    key: string;
    gives: readonly Reward[];
    isReached: boolean;
}

/** The two goals of an outfit: all that one body can wear, and all of it. */
export function getOutfitGoals(
    content: Collected,
    name: string,
    { kinds }: Pick<Collection, 'kinds'>,
): { body: Goal; outfit: Goal } | undefined {
    const { items = {}, collection } = content;
    const outfit = collection?.outfits[name];
    if (!collection || !outfit) return undefined;
    const tier = collection.tiers.find((one) =>
        outfit.kinds.some((kind) => items[kind] && dropsIn(items[kind], one)),
    );
    const hasAll = (wanted: readonly string[]) =>
        wanted.length > 0 && wanted.every((kind) => kinds.includes(kind));
    const suits = Object.values(content.bodies ?? {}).map(({ slots }) =>
        outfit.kinds.filter((kind) => {
            const def = items[kind];
            return def && slots.some((slot) => fitsSlot(def, slot));
        }),
    );
    return {
        body: { key: `body:${name}`, gives: tier?.body ?? [], isReached: suits.some(hasAll) },
        outfit: {
            key: `outfit:${name}`,
            gives: tier?.outfit ?? [],
            isReached: hasAll(outfit.kinds),
        },
    };
}

function listGoals(content: Collected, collection: Pick<Collection, 'kinds'>): Goal[] {
    const { outfits = {}, uniques = {} } = content.collection ?? {};
    return [
        ...Object.keys(outfits).flatMap((name) =>
            Object.values(getOutfitGoals(content, name, collection) ?? {}),
        ),
        ...Object.entries(uniques).map(([kind, gives]) => ({
            ...{ key: `unique:${kind}`, gives },
            isReached: collection.kinds.includes(kind),
        })),
    ];
}

/** What someone has with a reward. */
function giveReward(account: Account, reward: Reward): Account {
    switch (reward.type) {
        case 'scrap':
            return { ...account, scrap: account.scrap + reward.amount };
    }
}

/** What someone has with this kind in their collection, and what that gave them. */
export interface Unlocked {
    account: Account;
    rewards: readonly Reward[];
    /** The outfit that this finished, by its name in `CollectionDef.outfits`. */
    outfit?: string;
}

/** Adds a kind that is missing. `level` is that of the item. */
export function unlock(content: Collected, before: Account, kind: string, level = 1): Unlocked {
    const { collection: had } = before;
    const def = content.items?.[kind];
    const kinds = [...had.kinds, kind];
    // By what was given rather than by what is new, so that nothing is ever given twice, or forgotten.
    const reached = listGoals(content, { kinds }).filter(
        ({ key, isReached }) => isReached && !had.rewarded.includes(key),
    );
    const rewards = [
        ...(def && !isUnique(def) ? (content.collection?.piece(level) ?? []) : []),
        ...reached.flatMap(({ gives }) => gives),
    ];
    const rewarded = [...had.rewarded, ...reached.map(({ key }) => key)];
    const outfit = Object.keys(content.collection?.outfits ?? {}).find((name) =>
        reached.some(({ key }) => key === `outfit:${name}`),
    );
    return {
        account: rewards.reduce(giveReward, { ...before, collection: { kinds, rewarded } }),
        rewards,
        ...(outfit !== undefined && { outfit }),
    };
}

/** Takes kinds out again, for whoever tests it, with the goals that they were part of. Keeps the rewards. */
export function lock(
    content: Collected,
    before: Account,
    isGone: (kind: string) => boolean,
): Account {
    const kinds = before.collection.kinds.filter((kind) => !isGone(kind));
    const reached = listGoals(content, { kinds }).filter(({ isReached }) => isReached);
    const rewarded = before.collection.rewarded.filter((key) =>
        reached.some((goal) => goal.key === key),
    );
    return { ...before, collection: { kinds, rewarded } };
}

/** Whether something is worth asking about once more before it is used up: a rare or better, or a unique. */
export function isPrecious({ items }: Pick<Content, 'items'>, item: Item): boolean {
    const order = Object.keys(RARITIES) as Rarity[];
    const def = items?.[item.kind];
    const isRare = order.indexOf(getRarity(item)) >= order.indexOf('rare');
    return isRare || (def !== undefined && isUnique(def));
}

/**
 * Why nothing is handed in. `gone` is an item that isn't in the bag, `known` one of a kind that they have
 * already, and `notWanted` one that there is no place for.
 */
export type HandInProblem = 'outOfReach' | 'gone' | 'known' | 'notWanted';

/** What someone carries and has after handing in something from their bag, or why they can't. */
export function handIn(
    content: Collected,
    { inventory, account }: { inventory: Inventory; account: Account },
    id: number,
): (Unlocked & { inventory: Inventory }) | HandInProblem {
    // Never what is worn or in hand, which may have been worn a moment ago.
    const item = inventory.bag.find((one) => one.item.id === id)?.item;
    if (!item) return 'gone';
    if (!isCollected(content, item.kind)) return 'notWanted';
    if (account.collection.kinds.includes(item.kind)) return 'known';
    const paid = Object.fromEntries(
        Object.entries(account.paid).filter(([bought]) => bought !== `${id}`),
    );
    return {
        ...unlock(content, { ...account, paid }, item.kind, item.level),
        inventory: { ...inventory, bag: inventory.bag.filter((one) => one.item !== item) },
    };
}

/** What handing something in would do for someone where they stand, or why it can't be done. */
export function planHandIn(
    content: Content,
    world: Pick<World, 'plainEntities' | 'actors' | 'accounts'>,
    actor: Actor,
    id: number,
): ReturnType<typeof handIn> {
    const { inventory } = actor;
    const account = getAccountInReach(content, world, actor, { opens: 'collection' });
    if (!inventory || !account) return 'outOfReach';
    return handIn(content, { inventory, account }, id);
}
