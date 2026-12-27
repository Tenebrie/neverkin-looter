import { content } from '../../content/gameContent.ts';
import { getAffixDef, getRarity, isUnique } from '../../sim/affixes.ts';
import { getSkillDef } from '../../sim/content.ts';
import type { Item } from '../../sim/items.ts';
import { getItemDef } from '../../sim/items.ts';
import { make } from '../../workshopKit/pageParts.ts';
import { makeAffixCard, makeItemCard, makeKnownName, makeSkillCard } from '../cards.ts';
import { formatAmount, formatTimes, makeFigure } from '../charts/chartParts.ts';
import { BUILDS, getExpectedDamage } from '../expectedCurve.ts';
import type { GearMeasurements, MeasuredBuild } from '../measurements.ts';
import { getItemPlace } from '../measuring/measureItems.ts';
import { PLACES } from './itemSection.ts';
import type { NumbersView } from './sectionParts.ts';
import { BUILD_COLORS, formatShare } from './sectionParts.ts';

/** How many of the best there are, see `chooseBuilds.ts`. */
const BEST = 10;
/** From so many of the best on, something that they share is worth a line. */
const SHARED = 3;

const ALL_PLACES: Readonly<Record<string, string>> = { weapon: 'Weapons', ...PLACES };

/** Everything that someone wears in one place, once if it fills two slots. */
const listWorn = ({ worn }: MeasuredBuild, place: string): Item[] =>
    [...new Map(Object.values(worn).map((item) => [item.id, item])).values()].filter(
        ({ kind }) => getItemPlace(getItemDef(content, kind)) === place,
    );

const listAffixes = ({ worn }: MeasuredBuild): Set<string> =>
    new Set(Object.values(worn).flatMap(({ affixes = [] }) => affixes.map(({ id }) => id)));

const wears = ({ worn }: MeasuredBuild, kind: string) =>
    Object.values(worn).some((item) => item.kind === kind);

/** The best players, the one in the middle and the worst, each with everything that they wear. */
export function makeBuildSection(
    { address, nameOf }: NumbersView,
    { builds, affixes, level }: GearMeasurements,
): HTMLElement {
    const { kind, build, enemies } = address;
    const color = BUILD_COLORS[build];
    const against = enemies === 5 ? 'five enemies' : 'one enemy';
    const own = builds
        .filter((one) => one.kind === kind && one.build === build)
        .sort((a, b) => a.ranks[enemies] - b.ranks[enemies]);
    const last = own.at(-1)?.ranks[enemies] ?? 0;
    const middle = Math.ceil(last / 2);
    const best = own.filter(({ ranks }) => ranks[enemies] <= BEST);
    const shown = own.filter(
        ({ ranks }) => ranks[enemies] <= BEST || [middle, last].includes(ranks[enemies]),
    );
    const nameRank = (rank: number) =>
        rank === last ? 'Worst' : rank === middle ? 'Middle' : `${rank}`;
    const tint = (count: number) =>
        `color-mix(in srgb, ${color} ${Math.round((count / best.length) * 45)}%, transparent)`;
    const makeItem = (item: Item) => {
        const def = getItemDef(content, item.kind);
        const name = makeKnownName(
            def.name,
            makeItemCard(item),
            isUnique(def) ? 'unique' : getRarity(item),
        );
        const count = best.filter((one) => wears(one, item.kind)).length;
        const line = make('div', { className: 'worn' }, name);
        line.style.background = tint(count);
        return line;
    };
    const places = Object.keys(ALL_PLACES).filter((place) =>
        shown.some((one) => listWorn(one, place).length > 0),
    );
    const rows = shown.map((one) =>
        make(
            'tr',
            {},
            make('th', {}, nameRank(one.ranks[enemies])),
            make(
                'td',
                { className: 'number' },
                formatTimes(one.damage[enemies] / getExpectedDamage(enemies, level)),
            ),
            make('td', { className: 'number' }, `${formatAmount(one.secondsToDie)} s`),
            ...places.map((place) => make('td', {}, ...listWorn(one, place).map(makeItem))),
        ),
    );
    const skills = own[0]?.skills ?? [];
    const table = makeFigure(
        `The best ${BEST} of ${last}, the middle and the worst, against ${against}`,
        'Damage as a multiple of what it should be, how long an ideal mob takes to kill them, and everything that they wear. The stronger the colour behind a base, the more of the best ten wear it.',
        make(
            'p',
            { className: 'skills' },
            'The best one uses ',
            ...skills.flatMap((skill, index) => [
                ...(index > 0 ? [' and '] : []),
                makeKnownName(
                    getSkillDef(content, skill).name ?? skill,
                    makeSkillCard(kind, skill),
                ),
            ]),
        ),
        make(
            'div',
            { className: 'plot' },
            make(
                'table',
                { className: 'worth builds' },
                make(
                    'thead',
                    {},
                    make(
                        'tr',
                        {},
                        ...[
                            '',
                            'Damage',
                            'Lasts',
                            ...places.map((one) => ALL_PLACES[one] ?? one),
                        ].map((one) => make('th', {}, one)),
                    ),
                ),
                make('tbody', {}, ...rows),
            ),
        ),
    );
    const shared = affixes
        .map((affix) => ({
            affix,
            count: best.filter((one) => listAffixes(one).has(affix.id)).length,
        }))
        .filter(({ count }) => count >= SHARED)
        .sort((a, b) => b.count - a.count || a.affix.wornBy - b.affix.wornBy);
    const common = makeFigure(
        'Affixes that the best share',
        `Those that at least ${SHARED} of the best ${best.length} wear, and how many of all players of every class do.`,
        make(
            'div',
            { className: 'plot' },
            make(
                'table',
                { className: 'worth' },
                make(
                    'thead',
                    {},
                    make(
                        'tr',
                        {},
                        ...['Affix', 'Kind', 'Of the best', 'Of all'].map((one) =>
                            make('th', {}, one),
                        ),
                    ),
                ),
                make(
                    'tbody',
                    {},
                    ...shared.map(({ affix, count }) => {
                        const cell = make(
                            'td',
                            { className: 'number' },
                            `${count} of ${best.length}`,
                        );
                        cell.style.background = tint(count);
                        return make(
                            'tr',
                            {},
                            make('th', {}, makeKnownName(affix.name, makeAffixCard(affix, level))),
                            make('td', {}, getAffixDef(content, affix.id).kind),
                            cell,
                            make('td', { className: 'number' }, formatShare(affix.wornBy)),
                        );
                    }),
                ),
            ),
        ),
    );
    return make(
        'section',
        { id: 'builds' },
        make(
            'h2',
            {},
            `Builds at level ${level}: ${nameOf(kind)}, ${BUILDS[build].name.toLowerCase()} players`,
        ),
        table,
        common,
    );
}
