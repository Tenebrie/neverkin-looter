import type { FieldValue, Subject } from '../net/workshopChanges.ts';
import { getAffixName, getFieldLabel } from '../net/workshopChangeText.ts';
import { STATS_FIELD } from '../net/workshopChanges.ts';
import type { AffixDef, AffixKind } from '../sim/affixes.ts';
import { getRollRange, isUnique } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import type { StatName } from '../sim/stats.ts';
import { FLAT_STATS } from '../sim/stats.ts';
import { countAffixChances } from './affixChances.ts';
import { listLinesOf } from './applyDraft.ts';
import {
    BASE_STATS,
    describeDropLevels,
    findOutfitOf,
    findRelatedBases,
    getFamilyTitle,
    getPlaces,
    groupByFamily,
    toTitle,
} from './catalogue.ts';
import { createDrawingsPane } from './drawingsPane.ts';
import {
    createPurposeField,
    createNoteField,
    createNumberField,
    createLevelsField,
    createTextField,
    createTagsField,
} from './fieldEditors.ts';
import { readPlain } from './lineWording.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import { rollPreview } from './previewPane.ts';
import type { ReachableAffix } from './reachableAffixes.ts';
import { getReach } from './reachableAffixes.ts';
import { createHeading, linkTo, makeSection } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import {
    findAdded,
    findShown,
    getContentOf,
    getLevel,
    getName,
    setField,
    getTopValue,
} from './workshopState.ts';

/** Every stat that its base has or had, and a way to add another. */
function createStatFields(workshop: Workshop, about: Subject): Part {
    const element = make('div', { className: 'stats' });
    let shown = '';
    let parts: Part[] = [];
    return {
        element,
        refresh() {
            const { stats = {} } = (findShown(workshop, about) ?? {}) as Partial<ItemDef>;
            const before = (workshop.base.items?.[about.id]?.stats ?? {}) as object;
            const names = [...new Set([...Object.keys(before), ...Object.keys(stats)])];
            if (names.join() !== shown || !element.hasChildNodes()) {
                const { content } = workshop.drafted;
                parts = names.map((name) =>
                    createNumberField({ workshop, about, field: STATS_FIELD + name }),
                );
                const others = BASE_STATS.filter((stat) => !names.includes(stat));
                const add = make(
                    'select',
                    { ariaLabel: 'Add a stat', dataset: { key: 'add stat' } },
                    make('option', { value: '' }, 'Add a stat'),
                    ...others.map((value) =>
                        make('option', { value }, getFieldLabel(STATS_FIELD + value, content)),
                    ),
                );
                add.onchange = () => {
                    workshop.draft.settle();
                    const stat = add.value as StatName;
                    // Something to see, as a stat of 0 doesn't show.
                    const share = FLAT_STATS.has(stat) ? 1 : 0.05;
                    const first: FieldValue = stat.endsWith('Resistance') ? 10 : share;
                    setField(workshop, about, STATS_FIELD + stat, first);
                };
                fill(
                    element,
                    ...parts.map((part) => part.element),
                    make(
                        'div',
                        { className: 'field' },
                        make('span', { className: 'caption' }),
                        make('div', { className: 'control' }, add),
                    ),
                );
                shown = names.join();
            }
            for (const part of parts) part.refresh();
        },
    };
}

const KIND_TITLES: Readonly<Record<AffixKind, string>> = { prefix: 'Prefixes', suffix: 'Suffixes' };

export const formatRange = ({ min, max }: { min: number; max: number }): string =>
    min === max ? `${min}` : `${min}–${max}`;

/** What an affix rolls at a level in all its tiers, such as `8–12`. */
export function describeRange(affix: AffixDef, level: number): string {
    const range = getRollRange(affix, level);
    if (!range) return `from level ${Math.min(...affix.tiers.map((one) => one.level))}`;
    return formatRange(range);
}

/** Every affix that the item can have, by family, and how often it does. */
function createPool(workshop: Workshop, about: Subject): Part {
    const element = make('div', { className: 'pool' });
    const makeRow = (
        content: Content,
        { id, affix, through }: ReachableAffix,
        chance: number | undefined,
        isRolled: boolean,
    ) => {
        const { wanted, rarity } = workshop.address;
        const level = getLevel(workshop, about);
        const value = getTopValue(affix, level) ?? 0;
        const lines = listLinesOf(content, id, value, level, workshop.drafted.describeLines);
        const isWanted = wanted.includes(id);
        const name = getAffixName(affix);
        const needed = through.map((one) => getName(workshop, { type: 'affix', id: one }));
        const show = make(
            'button',
            {
                ...{ type: 'button', className: 'quiet', disabled: !getRollRange(affix, level) },
                ariaLabel: `Show ${name} on the item`,
                attributes: { 'aria-pressed': `${isWanted}` },
                dataset: { key: `show ${id}` },
                onclick: () =>
                    workshop.go(
                        {
                            wanted: isWanted
                                ? wanted.filter((one) => one !== id)
                                : [...new Set([...wanted, ...through, id])],
                            // Common items have none, and magic ones no room for what alters them too.
                            ...(rarity === 'common' && { rarity: 'magic' }),
                            ...(through.length > 0 && rarity !== 'legendary' && { rarity: 'rare' }),
                        },
                        true,
                    ),
            },
            'Show',
        );
        return make(
            'tr',
            {
                dataset: { idle: `${getRollRange(affix, level) === undefined}` },
                ...(isRolled && {
                    className: 'rolled',
                    title: 'On the item to the right',
                }),
            },
            make(
                'td',
                { className: 'name' },
                make('a', { href: workshop.link({ view: 'affixes', id }) }, name),
                needed.length > 0 &&
                    make('span', { className: 'about needs' }, `with ${needed.join(' and ')}`),
            ),
            make('td', { className: 'line' }, lines.map(({ text }) => readPlain(text)).join(' · ')),
            make('td', { className: 'number' }, describeRange(affix, level)),
            make(
                'td',
                { className: 'number' },
                chance === undefined ? '' : `${Math.round(chance * 100)}%`,
            ),
            make('td', {}, show),
        );
    };
    return {
        element,
        refresh() {
            const content = getContentOf(workshop, about);
            const def = content.items?.[about.id];
            if (!def) return fill(element);
            const { rarity } = workshop.address;
            const level = getLevel(workshop, about);
            const chances =
                rarity === 'common'
                    ? undefined
                    : countAffixChances(content, about.id, level, rarity);
            const reachable = getReach(content, def).affixes;
            const families = groupByFamily(reachable.map(({ id, affix }) => [id, affix]));
            const byId = new Map(reachable.map((one) => [one.id, one]));
            const { item } = rollPreview(workshop, about, content);
            const rolled = new Set((item ? item.affixes : undefined)?.map(({ id }) => id));
            const bodies = (['prefix', 'suffix'] as const).map((kind) => {
                const some = families.filter((one) => one.kind === kind);
                const count = `${some.length} ${some.length === 1 ? 'family' : 'families'}`;
                return make(
                    'tbody',
                    { className: kind },
                    make('tr', {}, make('th', { colSpan: 5 }, `${KIND_TITLES[kind]} · ${count}`)),
                    ...some.flatMap(({ family, members }) => [
                        make(
                            'tr',
                            {
                                className: members.some(([id]) => rolled.has(id))
                                    ? 'family has-rolled'
                                    : 'family',
                            },
                            make('td', { colSpan: 5 }, getFamilyTitle(family)),
                        ),
                        ...members.flatMap(([id]) => {
                            const one = byId.get(id);
                            return one
                                ? [
                                      makeRow(
                                          content,
                                          one,
                                          chances && (chances.get(id) ?? 0),
                                          rolled.has(id),
                                      ),
                                  ]
                                : [];
                        }),
                    ]),
                );
            });
            const chanceOf = rarity === 'common' ? 'Chance' : `If ${rarity}`;
            fill(
                element,
                make(
                    'table',
                    {},
                    make(
                        'thead',
                        {},
                        make(
                            'tr',
                            {},
                            ...['Affix', 'Reads as', 'Rolls', chanceOf, ''].map((title, index) =>
                                make(
                                    'th',
                                    { className: [2, 3].includes(index) ? 'number' : '' },
                                    title,
                                ),
                            ),
                        ),
                    ),
                    ...bodies,
                ),
            );
        },
    };
}

/** When an item drops, such as `Drops at levels 1–5`. */
const describeDrop = (def: ItemDef): string =>
    def.drop ? `Drops at ${describeDropLevels(def) ?? 'every level'}` : 'Never drops';

/** The outfit that an item is a piece of, as a link to it as a whole. */
function linkToOutfit(workshop: Workshop, item: string): HTMLElement | undefined {
    const [id, outfit] = findOutfitOf(item) ?? [];
    if (id === undefined || !outfit) return undefined;
    const href = linkTo(workshop, { type: 'outfit', id });
    return make('a', { href, dataset: { key: 'outfit' } }, outfit.name);
}

/** What else is to be thought of when an item's numbers change, as those of others hang together with them. */
function listHints(workshop: Workshop, { id }: Subject): HTMLElement[] {
    const outfit = linkToOutfit(workshop, id);
    const { lower, higher } = findRelatedBases(workshop.base, id);
    const makeLink = ([other, { name }]: [string, ItemDef]) =>
        make('a', { href: workshop.link({ view: 'items', id: other }) }, name);
    const makeHint = (...text: (string | HTMLElement)[]) =>
        make('p', { className: 'help' }, ...text);
    return [
        ...(outfit === undefined
            ? []
            : [
                  makeHint(
                      'These are its share of what the whole outfit has, so other pieces of ',
                      outfit,
                      ' may have to change too.',
                  ),
              ]),
        ...(lower
            ? [
                  makeHint(
                      'The code works these out from ',
                      makeLink(lower),
                      ', with damage and amounts grown to where this one begins. To change both, change that one.',
                  ),
              ]
            : []),
        ...(higher
            ? [
                  makeHint(
                      makeLink(higher),
                      ' is worked out from these in the code, and changes with them. It doesn’t show that here.',
                  ),
              ]
            : []),
    ];
}

/** Everything about one item, to look at and to edit. */
export function createItemDetail(workshop: Workshop, about: Subject): Part {
    const def = findShown(workshop, about) as ItemDef;
    const isNew = findAdded(workshop, about) !== undefined;
    const options = { workshop, about };
    const heading = createHeading(workshop, about, () => {
        const shown = findShown(workshop, about) as ItemDef | undefined;
        const outfit = linkToOutfit(workshop, about.id);
        return [
            shown ? getPlaces(shown).map(toTitle).join(' and ') : '',
            shown && isUnique(shown) ? 'Unique' : '',
            outfit ? make('span', {}, 'A piece of ', outfit) : '',
            shown ? describeDrop(shown) : '',
        ].filter(Boolean);
    });
    const words = [
        createTextField({ ...options, field: 'name' }),
        ...(isNew ? [createPurposeField(workshop, about)] : []),
        ...(isUnique(def) || def.effect
            ? [createTextField({ ...options, field: 'effect', rows: 3 })]
            : []),
        createTextField({ ...options, field: 'flavor', rows: 2 }),
        createNoteField(options),
    ];
    const stats = createStatFields(workshop, about);
    const numbers = [
        ...(def.weapon
            ? [
                  createNumberField({ ...options, field: 'weapon.damage.min', isNeeded: true }),
                  createNumberField({ ...options, field: 'weapon.damage.max', isNeeded: true }),
                  createNumberField({ ...options, field: 'weapon.speed', unsaid: '100' }),
              ]
            : []),
        createTagsField(options),
        stats,
        createNumberField({ ...options, field: 'drop' }),
        createLevelsField(options),
    ];
    const pool = createPool(workshop, about);
    const pictures = [
        createTextField({ ...options, field: 'image.alt', rows: 4 }),
        createDrawingsPane(workshop, about),
    ];
    const parts = [heading, ...words, ...numbers, pool, ...pictures];
    const element = make(
        'main',
        { className: 'detail' },
        heading.element,
        makeSection('Words', ...words.map((part) => part.element)),
        makeSection('Base', ...listHints(workshop, about), ...numbers.map((part) => part.element)),
        makeSection('Affixes it can have', pool.element),
        makeSection('Picture', ...pictures.map((part) => part.element)),
    );
    return { element, refresh: () => parts.forEach((part) => part.refresh()) };
}
