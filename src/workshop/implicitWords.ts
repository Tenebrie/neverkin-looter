import { describeAffix } from '../client/statText.ts';
import type { Outfit } from '../content/defineOutfit.ts';
import type { ImplicitWords } from '../net/workshopChanges.ts';
import type { ImplicitDef } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import { getImplicit } from '../sim/items.ts';

// The implicits of an outfit as the workshop has them: what players read and how many pieces that takes, without what it does.

/** By the names that the code gives them. */
export type Outfits = Readonly<Record<string, Outfit<string>>>;

type Implicits = NonNullable<Content['implicits']>;

/** An implicit and the piece that has it. */
export interface PlacedImplicit extends ImplicitWords {
    on: string;
}

/** How many pieces a new one needs until someone says otherwise. */
export const USUAL_PIECES = 3;

/** Whether two of them read the same and need as much. */
export const isSameImplicit = (one: ImplicitWords | null, other: ImplicitWords | null): boolean =>
    one === other ||
    (one !== null &&
        other !== null &&
        one.pieces === other.pieces &&
        one.text.trim() === other.text.trim());

/** The implicit that a piece has in some content, with its marks, such as `[[unarmed]]`, or null for none. */
export function readImplicit(content: Content, kind: string): ImplicitWords | null {
    const implicit = content.items?.[kind] && getImplicit(content, { kind });
    const def = implicit && content.implicits?.[implicit.id];
    if (!def) return null;
    const lines = describeAffix(content, { id: 0, kind }, implicit);
    return { pieces: def.pieces, text: lines.map(({ text }) => text).join('\n') };
}

/** Every implicit of an outfit in some content, in the order of its pieces. */
export const listImplicits = (
    content: Content,
    { kinds }: Pick<Outfit<string>, 'kinds'>,
): PlacedImplicit[] =>
    kinds.flatMap((on) => {
        const implicit = readImplicit(content, on);
        return implicit ? [{ on, ...implicit }] : [];
    });

/**
 * A piece and what its implicit does, once it has this one instead of its own. That only says what it should do, and one without
 * words is none yet.
 */
export function withImplicit(
    { implicit: own, ...plain }: ItemDef,
    implicits: Implicits,
    kind: string,
    words: ImplicitWords | null,
): { item: ItemDef; implicits: Implicits } {
    const text = words?.text.trim() ?? '';
    if (!words || text === '') return { item: plain, implicits };
    const def: ImplicitDef = { name: plain.name, pieces: words.pieces, describe: () => text };
    return {
        item: { ...plain, implicit: { id: kind, value: own?.value ?? 0 } },
        implicits: { ...implicits, [kind]: def },
    };
}
