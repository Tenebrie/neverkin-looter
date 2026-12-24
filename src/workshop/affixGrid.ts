import type { AffixKind } from '../sim/affixes.ts';
import { RARITIES } from '../sim/affixes.ts';
import {
    getCoverage,
    getPlaces,
    groupByFamily,
    listAffixes,
    listItems,
    listPlaces,
    toTitle,
} from './catalogue.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import type { Workshop } from './workshopState.ts';

const COVERAGE = {
    all: { mark: '●', text: 'everything' },
    some: { mark: '◐', text: 'some items' },
    none: { mark: '', text: '' },
} as const;

/** Every affix by where it rolls, and how many families each place has. */
export function createAffixGrid(workshop: Workshop): Part {
    const element = make('main', { className: 'grid-view' });
    return {
        element,
        refresh() {
            const { content } = workshop.drafted;
            const places = listPlaces(content);
            const families = groupByFamily(listAffixes(content));
            const needed = RARITIES.legendary.ofEach;
            const makeCount = (kind: AffixKind, place: string) => {
                const count = families.filter(
                    (one) =>
                        one.kind === kind &&
                        one.members.some(
                            ([, affix]) => getCoverage(content, affix, place) !== 'none',
                        ),
                ).length;
                return make('td', { dataset: { short: `${count < needed}` } }, `${count}`);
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
                                        index === 0 ? toTitle(family) : '',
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
                                            affix.name || id,
                                        ),
                                    ),
                                    ...places.map((place) => {
                                        const { mark, text } =
                                            COVERAGE[getCoverage(content, affix, place)];
                                        const on = `${affix.name}: ${text} on ${toTitle(place)}`;
                                        return make('td', { title: text && on }, mark);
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
                    `● rolls on everything there, ◐ on some of it. A legendary needs ${needed} families of each kind, and a place with fewer is marked.`,
                ),
            );
        },
    };
}
