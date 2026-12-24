import type { FieldValue, Subject } from '../net/workshopChanges.ts';
import type { AffixDef } from '../sim/affixes.ts';
import type { Content, GlossaryEntry } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import type { ItemTagDef } from '../sim/itemTags.ts';

// Reads and changes plain data in definitions by path, such as `image.alt`.

/** Anything that the workshop changes. */
export type Definition = ItemDef | AffixDef | ItemTagDef | GlossaryEntry;

/** Where everything is that the workshop changes. */
export type Definitions = Pick<Content, 'items' | 'affixes' | 'itemTags' | 'glossary'>;

type Tree = Readonly<Record<string, unknown>>;

const isTree = (value: unknown): value is Tree => typeof value === 'object' && value !== null;

/** Only its own, never what every object has. */
const getOwn = (tree: unknown, name: string): unknown =>
    isTree(tree) && Object.hasOwn(tree, name) ? tree[name] : undefined;

/** With names in the same order, and lists of them too, as that means nothing in either. */
const sortNames = (_: string, value: unknown): unknown => {
    if (Array.isArray(value))
        return value.every((one) => typeof one === 'string') ? value.toSorted() : value;
    if (!isTree(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)));
};

/** Whether two values of a field mean the same. */
export const isSameValue = (one: FieldValue, other: FieldValue): boolean =>
    JSON.stringify(one, sortNames) === JSON.stringify(other, sortNames);

/** What a field holds, or null if the definition doesn't have it. */
export const readField = (def: Definition, field: string): FieldValue =>
    (field.split('.').reduce<unknown>(getOwn, def) as FieldValue | undefined) ?? null;

function setIn(tree: Tree, [name = '', ...rest]: readonly string[], value: FieldValue): Tree {
    if (rest.length > 0) {
        const inner = getOwn(tree, name);
        // Taking away what isn't there would leave an empty definition behind.
        if (!isTree(inner) && value === null) return tree;
        return { ...tree, [name]: setIn(isTree(inner) ? inner : {}, rest, value) };
    }
    if (value !== null) return { ...tree, [name]: value };
    return Object.fromEntries(Object.entries(tree).filter(([key]) => key !== name));
}

/** A copy of a definition with another value in one field. */
export const withField = <Def extends Definition>(
    def: Def,
    field: string,
    value: FieldValue,
): Def => setIn(def as unknown as Tree, field.split('.'), value) as unknown as Def;

export const findDef = (
    { items, affixes, itemTags, glossary }: Definitions,
    { type, id }: Subject,
): Definition | undefined => {
    const defs: Readonly<Record<string, Definition>> =
        { item: items, affix: affixes, tag: itemTags, keyword: glossary }[type] ?? {};
    return Object.hasOwn(defs, id) ? defs[id] : undefined;
};
