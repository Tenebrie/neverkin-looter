import type { FieldValue, Subject } from '../net/workshopChanges.ts';
import type { AffixDef } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';

// Reads and changes plain data in definitions by path, such as `image.alt`.

type Tree = Readonly<Record<string, unknown>>;

const isTree = (value: unknown): value is Tree => typeof value === 'object' && value !== null;

/** Only its own, never what every object has. */
const getOwn = (tree: unknown, name: string): unknown =>
    isTree(tree) && Object.hasOwn(tree, name) ? tree[name] : undefined;

/** What a field holds, or null if the definition doesn't have it. */
export const readField = (def: ItemDef | AffixDef, field: string): FieldValue =>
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
export const withField = <Def extends ItemDef | AffixDef>(
    def: Def,
    field: string,
    value: FieldValue,
): Def => setIn(def as unknown as Tree, field.split('.'), value) as unknown as Def;

export const findDef = (
    { items, affixes }: Pick<Content, 'items' | 'affixes'>,
    { type, id }: Subject,
): ItemDef | AffixDef | undefined => {
    const defs = (type === 'item' ? items : affixes) ?? {};
    return Object.hasOwn(defs, id) ? defs[id] : undefined;
};
