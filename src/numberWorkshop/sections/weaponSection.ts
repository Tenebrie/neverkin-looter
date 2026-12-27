import { content } from '../../content/gameContent.ts';
import { isUnique } from '../../sim/affixes.ts';
import { getItemDef } from '../../sim/items.ts';
import { make } from '../../workshopKit/pageParts.ts';
import { toTitle } from '../../workshop/catalogue.ts';
import { makeBaseCard, makeKnownName } from '../cards.ts';
import { makeBarChart } from '../charts/barCharts.ts';
import type { Format } from '../charts/chartParts.ts';
import { makeFigure } from '../charts/chartParts.ts';
import { BUILDS } from '../expectedCurve.ts';
import type { GearMeasurements, MeasuredArms } from '../measurements.ts';
import type { NumbersView } from './sectionParts.ts';
import { BUILD_COLORS, formatGain, formatShare, makeGainCell } from './sectionParts.ts';

const formatNext: Format = (value) => `${value.toFixed(2)}×`;
/** How many ways to arm oneself show as bars. */
const SHOWN = 10;

const nameWeapon = (kind: string): string => getItemDef(content, kind).name;

/** Such as `Swordcane ×2`, or `Swordcane alone` for one that leaves a hand empty. */
function nameArms([first = '', second]: readonly string[]): string {
    if (first === '') return 'Nothing';
    if (second === undefined)
        return (getItemDef(content, first).fills ?? 1) > 1
            ? nameWeapon(first)
            : `${nameWeapon(first)} alone`;
    return first === second
        ? `${nameWeapon(first)} ×2`
        : `${nameWeapon(first)} + ${nameWeapon(second)}`;
}

/** What each weapon is worth to the chosen players with every partner, and what they ended up holding. */
export function makeWeaponSection(
    { address, nameOf }: NumbersView,
    { arms, level, lives }: GearMeasurements,
): HTMLElement {
    const { kind, build, enemies } = address;
    const color = BUILD_COLORS[build];
    const against = enemies === 5 ? 'five enemies' : 'one enemy';
    const who = `${nameOf(kind)}, ${BUILDS[build].name.toLowerCase()} players`;
    const own = arms.filter((one) => one.kind === kind && one.build === build);
    const alike = lives / new Set(arms.map((one) => `${one.kind} ${one.build}`)).size;
    const tried = own
        .flatMap(({ gain, ...one }) => (gain ? [{ ...one, gain }] : []))
        .sort((a, b) => b.gain[enemies] - a.gain[enemies]);
    // Each where it is at its best, and so in the order of how good that is.
    const weapons = [...new Set(tried.flatMap((one) => one.weapons))];
    const isHeld = (weapon: string) =>
        own
            .filter((one) => one.weapons.includes(weapon))
            .reduce((sum, { heldBy }) => sum + heldBy, 0);
    const describeKind = (weapon: string) => {
        const def = getItemDef(content, weapon);
        return isUnique(def) ? 'unique' : toTitle(def.weapon?.kind ?? '').toLowerCase();
    };
    const best = makeBarChart({
        title: `Each weapon at its best, against ${against}, ${who}`,
        note: 'The same players in the same fights, with the partner that suits it most. Without affixes, next to the middle one of all ways to hold weapons, which is 1.',
        idealName: 'The middle',
        format: formatNext,
        rows: weapons.flatMap((weapon) => {
            const top = tried.find((one) => one.weapons.includes(weapon));
            return top
                ? [
                      {
                          ...{ name: nameWeapon(weapon), color, ideal: 1 },
                          value: 1 + top.gain[enemies],
                          card: makeBaseCard(weapon, level),
                          more: [
                              { name: 'at its best', value: nameArms(top.weapons) },
                              { name: 'kind', value: describeKind(weapon) },
                              { name: 'hold it', value: formatShare(isHeld(weapon)) },
                          ],
                      },
                  ]
                : [];
        }),
    });
    const held = makeBarChart({
        title: `What they ended up holding, ${who}`,
        note: `The share of ${alike} players who found their gear on their own. They go by stats alone, so they miss what an effect adds, or another version of a skill. The other two charts are from real fights.`,
        format: formatShare,
        width: 640,
        left: 230,
        rows: own
            .filter(({ heldBy }) => heldBy > 0)
            .sort((a, b) => b.heldBy - a.heldBy)
            .slice(0, SHOWN)
            .map(({ weapons: these, heldBy, havingIt, gain }) => ({
                ...{ name: nameArms(these), color, value: heldBy },
                more: [
                    {
                        name: 'more than the others like them deal',
                        value: havingIt ? formatGain(havingIt[enemies]) : '–',
                    },
                    {
                        name: 'next to the middle, without affixes',
                        value: gain ? formatGain(gain[enemies]) : '–',
                    },
                ],
            })),
    });
    const light = weapons.filter((one) => (getItemDef(content, one).fills ?? 1) === 1);
    const heavy = weapons.filter((one) => !light.includes(one));
    const find = (...these: string[]): MeasuredArms | undefined => {
        const wanted = these.toSorted().join('+');
        return own.find((one) => one.weapons.join('+') === wanted);
    };
    const makeCell = (...these: string[]) => {
        const found = find(...these);
        const cell = makeGainCell(found?.gain?.[enemies], formatGain, color);
        if (found) cell.title = `${nameArms(these)}: held by ${formatShare(found.heldBy)}`;
        return cell;
    };
    const makeName = (weapon: string) =>
        makeKnownName(nameWeapon(weapon), makeBaseCard(weapon, level));
    const pairs = makeFigure(
        `Every two weapons together, against ${against}, ${who}`,
        'More or less damage than the middle one of all ways to hold weapons. A weapon whose whole row stands out is too good, and a single cell is a pair that is.',
        make(
            'div',
            { className: 'plot' },
            make(
                'table',
                { className: 'worth pairs' },
                make(
                    'thead',
                    {},
                    make(
                        'tr',
                        {},
                        make('th', {}, 'With'),
                        make('th', {}, 'Alone'),
                        ...light.map((one) => make('th', {}, makeName(one))),
                    ),
                ),
                make(
                    'tbody',
                    {},
                    ...light.map((one) =>
                        make(
                            'tr',
                            {},
                            make('th', {}, makeName(one)),
                            makeCell(one),
                            ...light.map((other) => makeCell(one, other)),
                        ),
                    ),
                    ...heavy.map((one) =>
                        make(
                            'tr',
                            {},
                            make('th', {}, makeName(one)),
                            makeCell(one),
                            make(
                                'td',
                                { className: 'caption', colSpan: light.length },
                                'Takes both hands',
                            ),
                        ),
                    ),
                ),
            ),
        ),
    );
    return make(
        'section',
        { id: 'weapons' },
        make('h2', {}, `Weapons at level ${level}`),
        best,
        held,
        pairs,
    );
}
