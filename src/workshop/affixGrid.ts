import { getAffixName } from '../net/workshopChangeText.ts';
import type { AffixKind } from '../sim/affixes.ts';
import { RARITIES } from '../sim/affixes.ts';
import { getTagName } from '../net/workshopChangeText.ts';
import {
    countFamilies,
    getCoverage,
    getFamilyTitle,
    getPlaces,
    getTopLevel,
    groupByFamily,
    listAffixes,
    listItems,
    listPlaces,
    toTitle,
} from './catalogue.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { Workshop } from './workshopState.ts';

const COVERAGE = {
    all: { mark: '●', text: 'everything' },
    some: { mark: '◐', text: 'some items' },
    altered: { mark: '◇', text: 'what another affix alters' },
    /** It rolls there, but nothing has what it asks for. */
    vain: { mark: '○', text: 'nothing yet' },
    none: { mark: '', text: '' },
} as const;

/** As many as fit in a column, such as `sword or rapier +2`. */
const NAMES_SHOWN = 2;
const shorten = (names: readonly string[]): string => {
    const more = names.length - NAMES_SHOWN;
    return `${names.slice(0, NAMES_SHOWN).join(' or ')}${more > 0 ? ` +${more}` : ''}`;
};

/** Every affix by where it rolls, and how many families each place has. */
export function createAffixGrid(workshop: Workshop): Part {
    const element = make('main', { className: 'grid-view' });
    return {
        element,
        refresh() {
            const { content } = workshop.drafted;
            const places = listPlaces(content);
            const families = groupByFamily(
                listAffixes(content).filter(([, { shelved }]) => !shelved),
            );
            const needed = RARITIES.legendary.ofEach;
            const makeCount = (kind: AffixKind, place: string) => {
                // What each single item there can reach, as an affix may be on only some of them.
                const counts = listItems(content)
                    .filter(([, def]) => getPlaces(def).includes(place))
                    .map(([, def]) => countFamilies(content, def, kind, getTopLevel(def)));
                const [least, most] = [Math.min(...counts), Math.max(...counts)];
                return make(
                    'td',
                    { dataset: { short: `${least < needed}` } },
                    least === most ? `${least}` : `${least}–${most}`,
                );
            };
            const makeBody = (kind: AffixKind) =>
                make(
                    'tbody',
                    { className: kind },
                    make(
                        'tr',
                        { className: 'counts' },
                        make(
                            'th',
                            { colSpan: 2 },
                            `${kind === 'prefix' ? 'Prefix' : 'Suffix'} families`,
                        ),
                        ...places.map((place) => makeCount(kind, place)),
                    ),
                    ...families
                        .filter((one) => one.kind === kind)
                        .flatMap(({ family, members }) =>
                            members.map(([id, affix], index) =>
                                make(
                                    'tr',
                                    { className: index === 0 ? 'first' : '' },
                                    make(
                                        'td',
                                        { className: 'about' },
                                        index === 0 ? getFamilyTitle(family) : '',
                                    ),
                                    make(
                                        'th',
                                        {},
                                        make(
                                            'a',
                                            {
                                                className: 'row',
                                                href: workshop.link({ view: 'affixes', id }),
                                                dataset: { key: id },
                                            },
                                            getAffixName(affix),
                                        ),
                                    ),
                                    ...places.map((place) => {
                                        const rule = affix.rollsOn[place];
                                        const covered = getCoverage(content, id, place);
                                        const { mark, text } =
                                            COVERAGE[covered === 'none' && rule ? 'vain' : covered];
                                        const tags = (
                                            rule === undefined || rule === 'any' ? [] : rule
                                        ).map((tag) => getTagName(content, tag));
                                        const asked =
                                            tags.length > 0 ? `, if ${tags.join(' or ')}` : '';
                                        const on = `${getAffixName(affix)}: ${text} on ${toTitle(place)}${asked}`;
                                        return make(
                                            'td',
                                            { title: text && on },
                                            mark,
                                            tags.length > 0 &&
                                                make(
                                                    'span',
                                                    { className: 'about which' },
                                                    shorten(tags),
                                                ),
                                        );
                                    }),
                                ),
                            ),
                        ),
                );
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
                            make('th', {}, 'Family'),
                            make('th', {}, 'Affix'),
                            ...places.map((place) => {
                                const count = listItems(content).filter(([, def]) =>
                                    getPlaces(def).includes(place),
                                ).length;
                                return make(
                                    'th',
                                    {},
                                    make(
                                        'a',
                                        { href: workshop.link({ view: 'balance', id: place }) },
                                        toTitle(place),
                                    ),
                                    make('span', { className: 'about' }, `${count} items`),
                                );
                            }),
                        ),
                    ),
                    makeBody('prefix'),
                    makeBody('suffix'),
                ),
                make(
                    'p',
                    { className: 'help' },
                    `● rolls on everything there, ◐ on some of it, ◇ only once another affix has altered it, and ○ on nothing yet, with the tags that it asks for. Families are counted for each item there, from the fewest to the most. A legendary needs ${needed} families of each kind, and a place with fewer is marked.`,
                ),
            );
        },
    };
}
