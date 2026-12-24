import { glossary } from '../content/glossary.ts';
import type { FieldValue, Subject } from '../net/workshopChanges.ts';
import { STATS_FIELD } from '../net/workshopChanges.ts';
import type { AffixDef, AffixKind } from '../sim/affixes.ts';
import { getTier, growValue, isUnique, listAffixesFor } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { ItemDef } from '../sim/items.ts';
import type { StatName } from '../sim/stats.ts';
import { DAMAGE_TYPES, FLAT_STATS, resistanceOf } from '../sim/stats.ts';
import { getStatName } from '../client/statText.ts';
import { countAffixChances } from './affixChances.ts';
import { listLinesOf } from './applyDraft.ts';
import { findOutfit, getPlaces, groupByFamily, toTitle } from './catalogue.ts';
import { createDrawingsPane } from './drawingsPane.ts';
import {
    createAddedFields,
    createNoteField,
    createNumberField,
    createSpeedField,
    createStatField,
    createTextField,
} from './fieldEditors.ts';
import { readPlain } from './lineWording.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import { createHeading, makeSection } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { findAdded, findShown, getContentOf, setField } from './workshopState.ts';

/** Stats that a base can have, which are those whose tooltip has an icon for them. */
const BASE_STATS: readonly StatName[] = [
    ...Object.entries(glossary)
        .filter(([name, entry]) => 'icon' in entry && name !== 'attackSpeed')
        .map(([name]) => name as StatName),
    ...DAMAGE_TYPES.map(resistanceOf),
];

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
                    createStatField({ workshop, about, content, field: STATS_FIELD + name }),
                );
                const others = BASE_STATS.filter((stat) => !names.includes(stat));
                const add = make(
                    'select',
                    { ariaLabel: 'Add a stat', dataset: { key: 'add stat' } },
                    make('option', { value: '' }, 'Add a stat'),
                    ...others.map((value) =>
                        make('option', { value }, getStatName(content, value)),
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

/** What an affix rolls at a level, such as `8–12`. */
export function describeRange(affix: AffixDef, level: number): string {
    const tier = getTier(affix, level);
    if (!tier) return `from level ${Math.min(...affix.tiers.map((one) => one.level))}`;
    const [least, most] = [tier.min, tier.max].map((rolled) => growValue(affix, rolled, level));
    return least === most ? `${least}` : `${least}–${most}`;
}

/** Every affix that the item can have, by family, and how often it does. */
function createPool(workshop: Workshop, about: Subject): Part {
    const element = make('div', { className: 'pool' });
    const makeRow = (content: Content, id: string, affix: AffixDef, chance: number | undefined) => {
        const { level, wanted, rarity } = workshop.address;
        const tier = getTier(affix, level);
        const value = growValue(affix, tier?.max ?? affix.tiers[0]?.max ?? 0, level);
        const lines = listLinesOf(content, id, value, level, workshop.drafted.describeLines);
        const isWanted = wanted.includes(id);
        const show = make(
            'button',
            {
                ...{ type: 'button', className: 'quiet', disabled: !tier },
                ariaLabel: `Show ${affix.name} on the item`,
                attributes: { 'aria-pressed': `${isWanted}` },
                dataset: { key: `show ${id}` },
                onclick: () =>
                    workshop.go(
                        {
                            wanted: isWanted ? wanted.filter((one) => one !== id) : [...wanted, id],
                            // Common items have none.
                            ...(rarity === 'common' && { rarity: 'magic' }),
                        },
                        true,
                    ),
            },
            'Show',
        );
        return make(
            'tr',
            { dataset: { idle: `${!tier}` } },
            make(
                'td',
                { className: 'name' },
                make('a', { href: workshop.link({ view: 'affixes', id }) }, affix.name || id),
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
            const { level, rarity } = workshop.address;
            const chances =
                rarity === 'common'
                    ? undefined
                    : countAffixChances(content, about.id, level, rarity);
            const families = groupByFamily(listAffixesFor(content, def));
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
                            { className: 'family' },
                            make('td', { colSpan: 5 }, toTitle(family)),
                        ),
                        ...members.map(([id, affix]) =>
                            makeRow(content, id, affix, chances && (chances.get(id) ?? 0)),
                        ),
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

/** Everything about one item, to look at and to edit. */
export function createItemDetail(workshop: Workshop, about: Subject): Part {
    const def = findShown(workshop, about) as ItemDef;
    const isNew = findAdded(workshop, about) !== undefined;
    const outfit = findOutfit(about.id);
    const options = { workshop, about };
    const heading = createHeading(workshop, about, () => {
        const shown = findShown(workshop, about) as ItemDef | undefined;
        return [
            shown ? getPlaces(shown).map(toTitle).join(' and ') : '',
            shown && isUnique(shown) ? 'Unique' : '',
            outfit ? `A piece of ${outfit}` : '',
        ].filter(Boolean);
    });
    const words = [
        createTextField({ ...options, field: 'name' }),
        ...(isNew ? createAddedFields(workshop, about) : []),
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
                  createSpeedField({ ...options, field: 'weapon.speed' }),
              ]
            : []),
        stats,
        createNumberField({ ...options, field: 'drop' }),
    ];
    const pool = createPool(workshop, about);
    const pictures = [
        createTextField({ ...options, field: 'image.alt', rows: 4 }),
        createDrawingsPane(workshop, about),
    ];
    const parts = [heading, ...words, ...numbers, pool, ...pictures];
    const hint =
        outfit === undefined
            ? []
            : [
                  make(
                      'p',
                      { className: 'help' },
                      `These are its share of what the whole outfit has, so other pieces of ${outfit} may have to change too.`,
                  ),
              ];
    const element = make(
        'main',
        { className: 'detail' },
        heading.element,
        makeSection('Words', ...words.map((part) => part.element)),
        makeSection('Base', ...hint, ...numbers.map((part) => part.element)),
        makeSection('Affixes it can have', pool.element),
        makeSection('Picture', ...pictures.map((part) => part.element)),
    );
    return { element, refresh: () => parts.forEach((part) => part.refresh()) };
}
