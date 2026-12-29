import { describeAffix } from '../client/statText.ts';
import type { Outfit } from '../content/defineOutfit.ts';
import type { ImplicitWords } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';

// The implicit of an outfit as the workshop has it: the piece that has it and what players read, without what it does.

/** By the names that the code gives them. */
export type Outfits = Readonly<Record<string, Outfit<string>>>;

type Implicits = NonNullable<Content['implicits']>;

/** What an outfit without one has. */
export const NO_IMPLICIT: ImplicitWords = { on: null, text: '' };

/** Whether two of them read the same, on the same piece. */
export const isSameImplicit = (one: ImplicitWords, other: ImplicitWords): boolean =>
    one.on === other.on && one.text.trim() === other.text.trim();

/** The implicit that an outfit has in some content, with its marks, such as `[[unarmed]]`. */
export function readImplicit(
    content: Content,
    { kinds }: Pick<Outfit<string>, 'kinds'>,
): ImplicitWords {
    for (const kind of kinds) {
        const implicit = content.items?.[kind]?.implicit;
        if (!implicit) continue;
        const lines = describeAffix(content, { id: 0, kind }, implicit);
        return { on: kind, text: lines.map(({ text }) => text).join('\n') };
    }
    return NO_IMPLICIT;
}

/**
 * The pieces of an outfit and all implicits, once that outfit has this one instead of its own. It only says what it should do.
 * One that lacks its piece or its words is on none yet.
 */
export function withImplicit(
    { items, implicits }: { items: Readonly<Record<string, ItemDef>>; implicits: Implicits },
    { kinds }: Pick<Outfit<string>, 'kinds'>,
    { on, text }: ImplicitWords,
): { items: Record<string, ItemDef>; implicits: Implicits } {
    const pieces = Object.fromEntries(
        kinds.flatMap((kind) => {
            const def = items[kind];
            if (!def) return [];
            const { implicit, ...plain } = def;
            if (kind !== on || text.trim() === '') return [[kind, plain]];
            return [[kind, { ...plain, implicit: { id: kind, value: implicit?.value ?? 0 } }]];
        }),
    ) as Record<string, ItemDef>;
    const name = on === null ? undefined : pieces[on]?.name;
    if (on === null || name === undefined || text.trim() === '')
        return { items: pieces, implicits };
    return { items: pieces, implicits: { ...implicits, [on]: { name, describe: () => text } } };
}
