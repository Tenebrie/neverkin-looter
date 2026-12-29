import type {
    Change,
    FieldValue,
    NoteSubject,
    Subject,
    WorkshopAnswers,
    WorkshopRequest,
} from '../net/workshopChanges.ts';
import { getAffixName, toWords } from '../net/workshopChangeText.ts';
import type { AffixDef } from '../sim/affixes.ts';
import { getRollRange } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import type { AskServer } from '../workshopKit/pageConnection.ts';
import type { DraftedContent } from './applyDraft.ts';
import { applyDraft, listTemplatesOf } from './applyDraft.ts';
import { findFamily, isOwnFamily } from './affixFamilies.ts';
import { findOutfitById, fitLevel, listAffixes, listItems, toTitle } from './catalogue.ts';
import type { Definition } from './definitionFields.ts';
import { findDef, readField } from './definitionFields.ts';
import type { Draft } from './draft.ts';
import { getChangeKey } from './draft.ts';
import { isAskedFor, listAffixesGiving, withoutGiven, withoutTag } from './tagCatalogue.ts';
import type { Address } from './workshopAddress.ts';
import { formatAddress } from './workshopAddress.ts';

type Added = Extract<Change, { type: 'add' }>;

type Ask = AskServer<WorkshopRequest, WorkshopAnswers>;

/** What every view goes by: the game, the draft of changes to it, and what is open. */
export interface Workshop {
    readonly base: Content;
    readonly draft: Draft;
    /** The game with the draft applied. */
    readonly drafted: DraftedContent;
    readonly address: Address;
    /** Opens something. `replace` leaves no step to go back to, as for a level or a search. */
    go(to: Partial<Address>, replace?: boolean): void;
    /** The address of something else, as it would be opened from here. */
    link(to: Partial<Address>): string;
    ask: Ask;
}

export function createWorkshop(
    base: Content,
    draft: Draft,
    ask: Ask,
    nav: { getAddress: () => Address; go: (address: Address, replace: boolean) => void },
): Workshop {
    let entries: ReturnType<Draft['list']> | undefined;
    let drafted: DraftedContent | undefined;
    return {
        ...{ base, draft, ask },
        get address() {
            return nav.getAddress();
        },
        get drafted() {
            if (!drafted || entries !== draft.list()) {
                entries = draft.list();
                drafted = applyDraft(
                    base,
                    entries.map(({ change }) => change),
                );
            }
            return drafted;
        },
        go: (to, replace = false) => nav.go({ ...nav.getAddress(), ...to }, replace),
        // What was searched for or pinned here says nothing about the next one.
        link: (to) =>
            formatAddress({
                ...nav.getAddress(),
                ...{ search: '', wanted: [], within: '', copy: '' },
                ...to,
            }),
    };
}

/** Anything as the workshop shows it: with the draft, or as it was if that removes it. */
export const findShown = ({ base, drafted }: Workshop, subject: Subject): Definition | undefined =>
    findDef(drafted.content, subject) ?? findDef(base, subject);

/** What something is called wherever the workshop names it, also while it has no name. */
export function getName(workshop: Workshop, about: Subject): string {
    const def = findShown(workshop, about);
    if (!def) return about.id;
    return about.type === 'affix' ? getAffixName(def as AffixDef) : def.name || about.id;
}

/** The same for anything that a note can be about. */
export function getTitle(workshop: Workshop, about: NoteSubject): string {
    if (about.type === 'place') return toTitle(about.id);
    if (about.type === 'outfit') return findOutfitById(about.id)?.name ?? about.id;
    return getName(workshop, about);
}

/** The most that an affix comes to at a level, which its lines are shown for. */
export function getTopValue(affix: AffixDef, level: number): number | undefined {
    return (getRollRange(affix, level) ?? affix.tiers[0])?.max;
}

/**
 * The item level that something is shown at. An item only at those it drops at, so that opening a base
 * for high levels shows it at one of them, whatever level the last one was shown at.
 */
export function getLevel(workshop: Workshop, about: Subject): number {
    const { level } = workshop.address;
    const def = about.type === 'item' ? findShown(workshop, about) : undefined;
    return def ? fitLevel(def as ItemDef, level) : level;
}

/** The content to show something with: the game's own for what the draft removes. */
export const getContentOf = ({ base, drafted }: Workshop, subject: Subject): Content =>
    findDef(drafted.content, subject) ? drafted.content : base;

/** What texts about changes take names from, also of what the draft removes. */
export const getNames = ({ base, drafted }: Workshop): Content => ({
    ...drafted.content,
    itemTags: { ...base.itemTags, ...drafted.content.itemTags },
    glossary: { ...base.glossary, ...drafted.content.glossary },
});

export const isRemoved = ({ base, drafted }: Workshop, subject: Subject): boolean =>
    !findDef(drafted.content, subject) && findDef(base, subject) !== undefined;

/** How something was added, if the draft adds it. */
export function findAdded({ base, draft }: Workshop, about: Subject): Added | undefined {
    if (findDef(base, about)) return undefined;
    const key = getChangeKey({ type: 'add', about, fields: {}, does: '' });
    const change = draft.find(key)?.change;
    return change?.type === 'add' ? change : undefined;
}

/** What a field was, if the draft has another value for it. */
export function findBefore(
    { base, draft }: Workshop,
    about: Subject,
    field: string,
): { from: FieldValue } | undefined {
    const key = getChangeKey({ type: 'field', about, field, from: null, to: null });
    const def = findDef(base, about);
    return draft.find(key) && def ? { from: readField(def, field) } : undefined;
}

/** What gives a field another value, or nothing if there is nothing to change. */
function createFieldChange(
    workshop: Workshop,
    about: Subject,
    field: string,
    to: FieldValue,
): Change | undefined {
    const added = findAdded(workshop, about);
    if (added) return { ...added, fields: { ...added.fields, [field]: to } };
    const def = findDef(workshop.base, about);
    return def && { type: 'field', about, field, from: readField(def, field), to };
}

export function setField(workshop: Workshop, about: Subject, field: string, to: FieldValue): void {
    // As the game spells it, so that the family it is in already is no change.
    const family =
        field === 'family' && typeof to === 'string' ? findFamily(workshop.base, to) : undefined;
    const change = createFieldChange(workshop, about, field, family?.family ?? to);
    if (change) workshop.draft.set(change);
}

/** Removes a tag, and takes it off everything that has it or asks for it, all as one step. */
export function removeTag(workshop: Workshop, id: string): void {
    const about: Subject = { type: 'tag', id };
    const { content } = workshop.drafted;
    const uses = [
        ...listItems(content).flatMap(([item, { tags }]) => {
            if (!tags?.includes(id)) return [];
            const rest = tags.filter((tag) => tag !== id);
            const to = rest.length > 0 ? rest : null;
            return [createFieldChange(workshop, { type: 'item', id: item }, 'tags', to)];
        }),
        ...listAffixesGiving(content, id).flatMap(([affix, { alters }]) =>
            alters?.tags
                ? [
                      createFieldChange(
                          workshop,
                          { type: 'affix', id: affix },
                          'alters',
                          withoutGiven(alters, id),
                      ),
                  ]
                : [],
        ),
        ...listAffixes(content).flatMap(([affix, { rollsOn }]) =>
            Object.values(rollsOn).some((rule) => isAskedFor(rule, id))
                ? [
                      createFieldChange(
                          workshop,
                          { type: 'affix', id: affix },
                          'rollsOn',
                          withoutTag(rollsOn, id),
                      ),
                  ]
                : [],
        ),
    ].filter((change) => change !== undefined);
    // One that only the draft has goes with all that was said about it.
    const isAdded = findAdded(workshop, about) !== undefined;
    const said = listAbout(workshop, about).map(({ change }) => getChangeKey(change));
    workshop.draft.replaceAll(
        isAdded ? uses : [...uses, { type: 'remove', about }],
        isAdded ? said : [],
    );
}

/**
 * Adds copies of affixes to the draft, in a family of that name if there is one, and returns their ids.
 * Each has the lines, numbers and rules of the first, and says which of the game's it is like. It has no
 * name yet, as no two share one.
 */
export function copyAffixes(workshop: Workshop, ids: readonly string[], family?: string): string[] {
    const { base, drafted, draft } = workshop;
    const taken = new Set<string>();
    const copies = ids.flatMap((from): Added[] => {
        const source: Subject = { type: 'affix', id: from };
        const affix = findShown(workshop, source) as AffixDef | undefined;
        if (!affix) return [];
        const id = createId(
            `${toWords(from)} copy`,
            (one) =>
                taken.has(one) ||
                [base, drafted.content].some((content) =>
                    findDef(content, { type: 'affix', id: one }),
                ),
        );
        taken.add(id);
        const added = findAdded(workshop, source);
        const like = added ? added.like : from;
        const { level = 1 } = affix.tiers[0] ?? {};
        const lines = listTemplatesOf(
            getContentOf(workshop, source),
            ...([from, getTopValue(affix, level) ?? 0, level, drafted.describeLines] as const),
        );
        const { kind, rollsOn, tiers, guaranteed, grows, alters } = affix;
        return [
            {
                ...{ type: 'add', about: { type: 'affix', id } },
                ...(like !== undefined && { like }),
                fields: {
                    ...{
                        name: '',
                        kind,
                        family: family ?? (isOwnFamily(affix.family) ? '' : affix.family),
                        rollsOn,
                        tiers,
                    },
                    ...(guaranteed !== undefined && { guaranteed }),
                    ...(grows !== undefined && { grows }),
                    ...(alters && { alters }),
                },
                text: added?.text ?? lines.map(({ template }) => template).join('\n'),
                does: added?.does ?? '',
            },
        ];
    });
    draft.settle();
    draft.replaceAll(copies);
    return copies.map(({ about }) => about.id);
}

/** Adds a keyword for a word that a text marks, still without a meaning, and opens it to write that. */
export function addKeyword(workshop: Workshop, word: string): void {
    const { base, drafted, draft } = workshop;
    const isTaken = (id: string) =>
        [base, drafted.content].some((content) => findDef(content, { type: 'keyword', id }));
    const about = { type: 'keyword', id: createId(word, isTaken) } as const;
    // One written small is an ordinary word, which texts go on to write that way.
    const isPlainWord = word === word.toLowerCase();
    const name = word.replace(/(?<![\p{L}\p{N}'’])\p{L}/gu, (letter) => letter.toUpperCase());
    draft.settle();
    draft.set({
        ...{ type: 'add', about, does: '' },
        fields: { name, description: '', ...(isPlainWord && { isPlainWord }) },
    });
    workshop.go({ view: 'keywords', id: about.id, search: '', wanted: [] });
}

/** Every change of the draft that is about something. */
export const listAbout = ({ draft }: Workshop, { type, id }: NoteSubject) =>
    draft.list().filter(({ change: { about } }) => about.type === type && about.id === id);

/** A name in the code for something new, made from what players call it, that nothing else has. */
export function createId(name: string, isTaken: (id: string) => boolean): string {
    const words =
        name
            .normalize('NFKD')
            .replace(/['’\u0300-\u036f]/g, '')
            .match(/[a-z0-9]+/gi) ?? [];
    const joined = words
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join('')
        .slice(0, 48);
    const plain = /^[a-z]/i.test(joined) ? joined : `New${joined}`;
    const id = plain.charAt(0).toLowerCase() + plain.slice(1);
    const isFree = (one: string) => !isTaken(one) && !(one in Object.prototype) && one !== 'new';
    if (isFree(id)) return id;
    let count = 2;
    while (!isFree(`${id}${count}`)) count++;
    return `${id}${count}`;
}
