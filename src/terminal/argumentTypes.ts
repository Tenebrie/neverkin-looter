import type { Content } from '../sim/content.ts';
import { getActorDefOfKind, listPlayerKinds } from '../sim/content.ts';
import { describeRollsOn, RARITIES } from '../sim/affixes.ts';
import type { Rarity } from '../sim/affixes.ts';
import { isGrown } from '../sim/grownItems.ts';
import { getItemTags } from '../sim/itemTags.ts';
import type { ItemDef } from '../sim/items.ts';
import { CommandError } from './commandError.ts';
import type { Argument, Vocabulary } from './defineCommand.ts';
import type { Suggestion } from './matching.ts';
import { findMeant } from './matching.ts';

// The kinds of values that commands take. All names come from the content, and part of one is enough
// if it is clear which is meant.

type Bound = number | ((known: Vocabulary) => number);
const resolve = (bound: Bound, known: Vocabulary) =>
    typeof bound === 'number' ? bound : bound(known);

/** A number between two, both included. */
export function number({
    label,
    least = -Infinity,
    most = Infinity,
    isWhole = false,
}: {
    label?: string;
    least?: Bound;
    most?: Bound;
    isWhole?: boolean;
} = {}): Argument<number> {
    const describe = (known: Vocabulary) => {
        const [from, to] = [resolve(least, known), resolve(most, known)];
        const kind = isWhole ? 'a whole number' : 'a number';
        if (from > -Infinity && to < Infinity) return `${kind} from ${from} to ${to}`;
        if (from > -Infinity) return `${kind} from ${from} on`;
        return to < Infinity ? `${kind} up to ${to}` : kind;
    };
    return {
        ...(label !== undefined && { label }),
        read(word, known) {
            const value = word.trim() === '' ? NaN : Number(word);
            const isAllowed =
                Number.isFinite(value) &&
                value >= resolve(least, known) &&
                value <= resolve(most, known) &&
                (!isWhole || Number.isInteger(value));
            if (!isAllowed) throw new CommandError(`"${word}" is not ${describe(known)}`);
            return value;
        },
        describe,
    };
}

/** One of several names. */
export function oneOf<Name extends string = string>(
    label: string,
    getNames: (known: Vocabulary) => readonly Suggestion[],
): Argument<Name> {
    return {
        label,
        read: (word, known) => findMeant(word, getNames(known), label).value as Name,
        suggest: getNames,
    };
}

const fromRecord =
    <Def>(
        get: (content: Content) => Readonly<Record<string, Def>> | undefined,
        note: (def: Def, name: string) => string | undefined,
        isIncluded: (def: Def) => boolean = () => true,
    ) =>
    ({ content }: Vocabulary): Suggestion[] =>
        Object.entries(get(content) ?? {}).flatMap(([value, def]) => {
            if (!isIncluded(def)) return [];
            const text = note(def, value);
            return [{ value, ...(text !== undefined && { note: text }) }];
        });

export const monster = oneOf(
    'monster',
    fromRecord(
        ({ actors }) => actors,
        ({ name, title }) => name ?? title,
        ({ team }) => team === 'monsters',
    ),
);

export const playerClass = oneOf('class', ({ content }) =>
    listPlayerKinds(content).map((value) => {
        const { name } = getActorDefOfKind(content, value);
        return { value, ...(name !== undefined && { note: name }) };
    }),
);

/** The slots that take an item, as in `SlotDef.takes`. */
export const listWornOn = ({ wornOn }: Pick<ItemDef, 'wornOn'>): readonly string[] =>
    [wornOn].flat();

const listAllItems = fromRecord(
    ({ items }) => items,
    (def) => `${def.name}, ${listWornOn(def).join(' or ')}`,
);
/** All but what is part of a body, which nobody can be given. */
const listItems = (known: Vocabulary) =>
    listAllItems(known).filter(({ value }) => !isGrown(known.content, value));
export const item = oneOf('item', listItems);

/** What sets some items apart: a slot, a tag that they have, or the name of one. */
export const droppable = oneOf('slot, tag or item', (known) => {
    const { items = {}, affixes = {}, itemTags, weaponKinds } = known.content;
    const defs = Object.values(items);
    const slots = [...new Set(defs.flatMap(listWornOn))];
    // Also those that only an affix gives, see `AffixDef.alters`.
    const given = Object.values(affixes).flatMap(({ alters, shelved }) =>
        shelved || !alters
            ? []
            : [...(alters.tags ?? []), ...(alters.weakType ? [alters.weakType] : [])],
    );
    const tags = [...new Set([...defs.flatMap(getItemTags), ...given])].filter(
        (tag) => !slots.includes(tag),
    );
    // The only weapon of its kind can be called like that kind.
    const isNew = ({ value }: Suggestion) => !tags.includes(value) && !slots.includes(value);
    const describeTag = (tag: string) => {
        const weapon = weaponKinds?.[tag];
        return weapon ? `any ${weapon.name}` : `anything ${itemTags?.[tag]?.name ?? tag}`;
    };
    return [
        ...slots.map((value) => ({ value, note: 'anything for this slot' })),
        ...tags.map((value) => ({ value, note: describeTag(value) })),
        ...listItems(known).filter(isNew),
    ];
});

export const affix = oneOf('affix', ({ content, affixTexts }) =>
    Object.entries(content.affixes ?? {}).map(([value, { name, kind, rollsOn }]) => ({
        value,
        note:
            affixTexts?.[value] ??
            `${name}, ${kind} on ${describeRollsOn(rollsOn) || 'only what always has it'}`,
    })),
);

export const buff = oneOf(
    'buff',
    fromRecord(
        ({ buffs }) => buffs,
        ({ name, maxStacks = 1 }) =>
            [name, maxStacks > 1 && Number.isFinite(maxStacks) ? `up to ${maxStacks}` : undefined]
                .filter(Boolean)
                .join(', ') || undefined,
    ),
);

export const rarity = oneOf<Rarity>('rarity', () =>
    Object.entries(RARITIES).map(([value, { least, most }]) => ({
        value,
        note: most === 0 ? 'no affixes' : `${least} to ${most} affixes`,
    })),
);

/** What sets a unit of monsters apart, such as `rare`. */
export const unitRank = oneOf(
    'rank',
    fromRecord(
        ({ unitRanks }) => unitRanks,
        ({ count }) => {
            const [least, most] = typeof count === 'number' ? [count, count] : count;
            const many = least === most ? `${least}` : `${least} to ${most}`;
            return `${many} modifier${most === 1 ? '' : 's'}`;
        },
    ),
);

/** What units of some rank can have. */
export const modifier = oneOf('modifier', ({ content }) =>
    [...new Set(Object.values(content.unitRanks ?? {}).flatMap(({ modifiers }) => modifiers))].map(
        (value) => {
            const { description } = content.buffs?.[value] ?? {};
            return { value, ...(description !== undefined && { note: description }) };
        },
    ),
);

/** A level that rifts can have, whether or not it is open. */
export const riftLevel = number({
    least: 1,
    most: ({ content }) => content.rift?.levels?.highest ?? 1,
    isWhole: true,
});

/** Where rifts can be. */
export const riftPlace = oneOf('place', ({ content }) =>
    Object.keys(content.tilesets ?? {}).map((value) => ({ value })),
);

/** What colours the rifts of a place can lean towards, see `TilesetDef.moods`. */
export const riftMood = oneOf('mood', ({ content }) =>
    Object.values(content.tilesets ?? {}).flatMap(({ name, moods = {} }) =>
        Object.entries(moods).map(([value, mood]) => ({
            value,
            note: [mood.name, name].filter(Boolean).join(' '),
        })),
    ),
);

/** How hard rifts can be besides their level. */
export const riftDifficulty = oneOf('difficulty', ({ content }) =>
    Object.entries(content.rift?.difficulties ?? {}).map(([value, { text }]) => ({
        value,
        note: text,
    })),
);

/** A copy of the game. Where nothing is saved, `load` says so itself. */
export const savedGame: Argument<string> = {
    label: 'saved game',
    read: (word, { saves = [] }) =>
        saves.length === 0
            ? word
            : findMeant(
                  word,
                  saves.map((value) => ({ value })),
                  'saved game',
              ).value,
    suggest: ({ saves = [] }) => saves.map((value) => ({ value })),
};

/** A flag without a value. */
export const isSet: Argument<boolean> = { isSwitch: true, read: () => true };
