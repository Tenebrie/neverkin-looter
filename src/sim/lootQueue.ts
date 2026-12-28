import type { AffixDef, AffixKind, TierOdds } from './affixes.ts';
import {
    alterDef,
    getRarityFor,
    getRollRange,
    listRollable,
    RARITIES,
    rollValue,
    withRareName,
} from './affixes.ts';
import type { Content } from './content.ts';
import { canEverWear } from './content.ts';
import type { Item, ItemDef } from './items.ts';
import { getDropWeight } from './items.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import type { Actor, ActorIdentity } from './world.ts';

// Items that someone gets soon, in place of others that would have dropped for them, see `LootTable.fromQueue`. What
// is in the queue, and why, is up to content.

/** An affix by its id, or any of a family that fits the item. */
export type RecipeAffix = { readonly id: string } | { readonly family: string };

/**
 * What an item is going to be. Its level, the tiers of its affixes and what they roll are decided when it drops.
 * Plain data, which is saved with whoever it is for.
 */
export interface ItemRecipe {
    /** Key into `Content.items`: anything that drops, mementos and uniques too. */
    readonly kind: string;
    /** Exactly those that it gets, besides what its kind always has. Their number makes its rarity. None, if missing. */
    readonly affixes?: readonly RecipeAffix[];
}

/** Whoever has a queue, or could have. */
export type Queued = Pick<Actor, 'lootQueue'>;

/** For each affix of an item, those that it can be. */
type Choices = readonly (readonly (readonly [id: string, affix: AffixDef])[])[];
type Plan = { choices: Choices; problem?: never } | { problem: string; choices?: never };

const dropsAt = (def: ItemDef, level: number): boolean =>
    def.memento ? level >= def.memento.dropsFrom : getDropWeight(def, level) > 0;

/**
 * Works out what a recipe can become at an item level, by the same rules as `rollItem`, or why it can't drop. The
 * content is what is open to whoever it is for, see `openFor`.
 */
function planRecipe(
    content: Content,
    { kind, affixes: asked = [] }: ItemRecipe,
    level: number,
): Plan {
    const def = content.items?.[kind];
    if (!def) return { problem: `There is no ${kind}` };
    if (!dropsAt(def, level)) return { problem: `${kind} doesn't drop at level ${level}` };
    const listAt = (one: ItemDef) =>
        listRollable(content, one).filter(([, affix]) => getRollRange(affix, level) !== undefined);
    const plain = listAt(def);
    const wanted: readonly RecipeAffix[] = [
        ...(def.inherent ?? []).map((id) => ({ id })),
        ...asked,
    ];
    const altering = wanted.flatMap((one) =>
        'id' in one ? plain.filter(([id, { alters }]) => id === one.id && alters) : [],
    );
    // The others go by the item as it is with those. One that alters it has to be asked for by its id.
    const altered = listAt(altering.reduce((one, [, affix]) => alterDef(one, affix), def));
    const candidates = [...altering, ...altered.filter(([, { alters }]) => !alters)];
    const choices: Choices = wanted.map((one) =>
        candidates.filter(([id, { family }]) =>
            'id' in one ? id === one.id : family === one.family,
        ),
    );
    const missing = wanted.find((_, index) => choices[index]?.length === 0);
    if (missing) {
        const name = 'id' in missing ? missing.id : `The family ${missing.family}`;
        return { problem: `${name} can't be on ${kind} at level ${level}` };
    }
    const picked = choices.flatMap(([first]) => (first ? [first[1]] : []));
    const families = picked.map(({ family }) => family);
    const twice = families.find((family, index) => families.indexOf(family) !== index);
    if (twice !== undefined) return { problem: `${kind} would have two of the family ${twice}` };
    const { ofEach } = RARITIES[getRarityFor(picked.length)];
    const countOf = (side: AffixKind) => picked.filter((affix) => affix.kind === side).length;
    if (countOf('prefix') > ofEach || countOf('suffix') > ofEach)
        return { problem: `${kind} would have more than ${ofEach} of a kind` };
    const guaranteed = candidates.find(([, affix]) => affix.guaranteed)?.[1].family;
    if (picked.length > 0 && guaranteed !== undefined && !picked.some((one) => one.guaranteed))
        return { problem: `${kind} always has one of the family ${guaranteed} with any affix` };
    return { choices };
}

/** Why a recipe can't drop at an item level for whoever the content is open to, or undefined if it can. */
export const findRecipeProblem = (
    content: Content,
    recipe: ItemRecipe,
    level: number,
): string | undefined => planRecipe(content, recipe, level).problem;

/** What a new item is made with. */
interface Making {
    /** As it is open to whoever it is for, see `openFor`. */
    content: Content;
    level: number;
    rng: Rng;
    tierOdds?: TierOdds | undefined;
}

const pick = <T>(rng: Rng, list: readonly T[]): T | undefined =>
    list[Math.min(list.length - 1, Math.floor(getNextFloat(rng) * list.length))];

function make(kind: string, choices: Choices, { content, level, rng, tierOdds }: Making) {
    if (content.items?.[kind]?.memento) return { kind };
    const affixes = choices
        .flatMap((members) => {
            const [id, affix] = pick(rng, members) ?? [];
            if (id === undefined || !affix) return [];
            const value = rollValue(affix, level, rng, tierOdds);
            return [{ isSuffix: affix.kind === 'suffix', rolled: { id, value } }];
        })
        .sort((a, b) => Number(a.isSuffix) - Number(b.isSuffix))
        .map(({ rolled }) => rolled);
    return withRareName(content, rng, { kind, level, ...(affixes.length > 0 && { affixes }) });
}

/**
 * Rolls something from someone's queue, by chance one of those that can drop at this level. It leaves the queue only
 * if it `fits`. Otherwise, or if nothing can drop, there is nothing and all of it stays.
 */
export function takeFromQueue(
    owner: Queued,
    { fits, ...making }: Making & { fits: (item: Omit<Item, 'id'>) => boolean },
): Omit<Item, 'id'> | undefined {
    const { lootQueue = [] } = owner;
    const possible = lootQueue.flatMap((recipe, index) => {
        const { choices } = planRecipe(making.content, recipe, making.level);
        return choices ? [{ kind: recipe.kind, choices, index }] : [];
    });
    const one = pick(making.rng, possible);
    if (!one) return undefined;
    const item = make(one.kind, one.choices, making);
    if (!fits(item)) return undefined;
    owner.lootQueue = lootQueue.toSpliced(one.index, 1);
    return item;
}

/**
 * Adds recipes to someone's queue, whatever is still in it. The one way in. What they can never wear is left out, so
 * that a recipe can be for only some of the bodies that a class can have.
 */
export function addToQueue(
    content: Content,
    owner: ActorIdentity & Queued,
    recipes: readonly ItemRecipe[],
): void {
    const fitting = recipes.filter(({ kind }) => {
        const def = content.items?.[kind];
        return def?.memento !== undefined || (def && canEverWear(content, owner, def));
    });
    if (fitting.length > 0) owner.lootQueue = [...(owner.lootQueue ?? []), ...fitting];
}
