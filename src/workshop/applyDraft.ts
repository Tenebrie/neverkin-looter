import { describeAffix, splitLines } from '../client/statText.ts';
import { readTemplate } from '../net/lineTemplate.ts';
import { outfits } from '../content/allOutfits.ts';
import type { Change, FieldValue, Subject } from '../net/workshopChanges.ts';
import type { AffixDef } from '../sim/affixes.ts';
import type { Content, GlossaryEntry } from '../sim/content.ts';
import type { Item, ItemDef, RolledAffix } from '../sim/items.ts';
import type { ItemTagDef } from '../sim/itemTags.ts';
import { createFamilyFinder } from './affixFamilies.ts';
import type { Definition } from './definitionFields.ts';
import { findDef, isSameValue, readField, withField } from './definitionFields.ts';
import { getChangeKey } from './draft.ts';
import type { Outfits } from './implicitWords.ts';
import { isSameImplicit, readImplicit, withImplicit } from './implicitWords.ts';
import { getLineShape, retellLine, toTemplate } from './lineWording.ts';

/** How a change relates to the game as it is now, which may have gone on since it was made. */
export type ChangeState =
    | 'open'
    /** The game has it already. */
    | 'done'
    /** What it changes is no longer what it was, but the change still holds. */
    | 'moved'
    /** What it is about is no longer there. */
    | 'gone';

export type AffixLine = ReturnType<typeof describeAffix>[number];

/** The game with a draft applied, which everything in the workshop goes by. */
export interface DraftedContent {
    content: Content;
    /** By `getChangeKey`. */
    states: ReadonlyMap<string, ChangeState>;
    /** What a rolled affix reads as, as `describeAffix` says it, in the words of the draft. */
    describeLines: (content: Content, item: Item, rolled: RolledAffix) => AffixLine[];
}

/** The lines of one affix by itself, on an item of this level. */
export const listLinesOf = (
    content: Content,
    id: string,
    value: number,
    level: number,
    describe: DraftedContent['describeLines'] = describeAffix,
): AffixLine[] => describe(content, { id: 0, kind: '', level }, { id, value });

/** The same as templates, see `lineTemplate.ts`, which also say what goes with the value. */
export function listTemplatesOf(
    content: Content,
    id: string,
    value: number,
    level: number,
    describe?: DraftedContent['describeLines'],
): { text: string; template: string }[] {
    // Any other value does, as long as no number in the text stays the same by rounding.
    const others = listLinesOf(content, id, value * 2 + 10, level, describe);
    return listLinesOf(content, id, value, level, describe).map(({ text }, index) => ({
        text,
        template: toTemplate(text, others[index]?.text, value),
    }));
}

/** An item that starts as another one, without its story, its picture and what makes it unique. */
function copyItem(like: ItemDef): ItemDef {
    const { shape, icon, wornOn, fills, stats, weapon, tags, types, weakType } = like;
    return {
        ...{ name: '', shape, icon, wornOn },
        ...(fills !== undefined && { fills }),
        ...(stats && { stats }),
        ...(weapon && { weapon }),
        ...(tags && { tags }),
        ...(types && { types }),
        ...(weakType && { weakType }),
    };
}

/** An affix that says what it should do, and does nothing. Its lines are a template, see `lineTemplate.ts`. */
const createAffix = (text: string): AffixDef => ({
    ...{ name: '', kind: 'prefix', family: '', rollsOn: {}, tiers: [] },
    ...(text !== '' && { describe: (value) => readTemplate(text, value) }),
});

const NEW_WORD: ItemTagDef & GlossaryEntry = { name: '', description: '' };

export function applyDraft(
    base: Content,
    changes: readonly Change[],
    allOutfits: Outfits = outfits,
): DraftedContent {
    const items: Record<string, ItemDef> = { ...base.items };
    const affixes: Record<string, AffixDef> = { ...base.affixes };
    const itemTags: Record<string, ItemTagDef> = { ...base.itemTags };
    const glossary: Record<string, GlossaryEntry> = { ...base.glossary };
    const all: Record<Subject['type'], Record<string, Definition>> = {
        ...{ item: items, affix: affixes, tag: itemTags, keyword: glossary },
    };
    let { implicits = {} } = base;
    const toFamily = createFamilyFinder(base);
    const states = new Map<string, ChangeState>();
    const texts = new Map<string, Extract<Change, { type: 'text' }>[]>();

    const put = ({ type, id }: Subject, def: Definition) => void (all[type][id] = def);
    /** What a change asks a field to be. */
    const toWanted = ({ id }: Subject, field: string, value: FieldValue): FieldValue =>
        field === 'family' && typeof value === 'string' ? toFamily(value, id) : value;

    const apply = (change: Change): ChangeState => {
        if (change.type === 'note' && change.about.type === 'place') return 'open';
        if (change.about.type === 'outfit') {
            const outfit = Object.hasOwn(allOutfits, change.about.id)
                ? allOutfits[change.about.id]
                : undefined;
            if (!outfit) return 'gone';
            if (change.type !== 'implicit') return 'open';
            const { on, from, to } = change;
            if (on === null) return 'open';
            const piece = items[on];
            if (!piece || !outfit.kinds.includes(on)) return 'gone';
            const now = readImplicit(base, on);
            if (isSameImplicit(now, to)) return 'done';
            const told = withImplicit(piece, implicits, on, to);
            items[on] = told.item;
            ({ implicits } = told);
            return isSameImplicit(now, from) ? 'open' : 'moved';
        }
        const about = change.about as Subject;
        const known = findDef(base, about);
        if (change.type === 'add') {
            if (known) return 'done';
            const like = base.items?.[change.like ?? ''];
            if (about.type === 'item' && !like) return 'gone';
            const start =
                about.type === 'affix'
                    ? createAffix(change.text ?? '')
                    : about.type === 'item' && like
                      ? copyItem(like)
                      : NEW_WORD;
            put(
                about,
                Object.entries(change.fields).reduce<Definition>(
                    (def, [field, value]) => withField(def, field, toWanted(about, field, value)),
                    start,
                ),
            );
            return 'open';
        }
        if (change.type === 'remove') {
            delete all[about.type][about.id];
            return known ? 'open' : 'done';
        }
        // What was added in the draft counts too, such as for a note on it.
        const def = findDef({ items, affixes, itemTags, glossary }, about) ?? known;
        if (!def) return 'gone';
        if (change.type === 'field') {
            const [part = ''] = change.field.split('.');
            // Numbers of a weapon alone make none.
            if (part === 'weapon' && !(def as ItemDef).weapon) return 'gone';
            const now = readField(def, change.field);
            const to = toWanted(about, change.field, change.to);
            if (isSameValue(now, to)) return 'done';
            put(about, withField(def, change.field, to));
            return isSameValue(now, change.from) ? 'open' : 'moved';
        }
        if (change.type === 'text') {
            const lines = listLinesOf(base, about.id, change.value, change.level);
            const has = (text: string) =>
                lines.some((line) => getLineShape(line.text) === getLineShape(text));
            if (has(change.from)) {
                texts.set(about.id, [...(texts.get(about.id) ?? []), change]);
                return lines.some(({ text }) => text === change.from) ? 'open' : 'moved';
            }
            const told = splitLines(readTemplate(change.text, change.value));
            return told.length > 0 && told.every(has) ? 'done' : 'gone';
        }
        if (change.type === 'drawing' && change.verdict === 'choose') {
            const { style, seed } = (def as ItemDef).image ?? {};
            if (seed === undefined) return 'open';
            // Drawings are named by their seed. Runs end with their style, after `pc` if drawn there.
            const isFromPc = typeof seed === 'object';
            const isShown =
                change.file === `${about.id}-${isFromPc ? seed.pc : seed}.webp` &&
                change.run.endsWith(`-${style}`) &&
                change.run.endsWith(`-pc-${style}`) === isFromPc;
            return isShown ? 'done' : 'open';
        }
        return 'open';
    };
    // First what is new, so that everything else can be about it, and last what goes.
    const rank = ({ type }: Change) => (type === 'add' ? 0 : type === 'remove' ? 2 : 1);
    for (const change of changes.toSorted((a, b) => rank(a) - rank(b)))
        states.set(getChangeKey(change), apply(change));

    return {
        content: { ...base, items, affixes, itemTags, glossary, implicits },
        states,
        describeLines: (content, item, rolled) =>
            describeAffix(content, item, rolled).flatMap((line) => {
                const edits = texts.get(rolled.id) ?? [];
                const text = edits
                    .map((edit) => retellLine(edit, line.text, rolled.value))
                    .find((told) => told !== undefined);
                if (text === undefined) return [line];
                return splitLines(text).map((one) => ({ ...line, text: one }));
            }),
    };
}
