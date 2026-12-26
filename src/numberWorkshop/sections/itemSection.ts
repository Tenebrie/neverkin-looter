import { content } from '../../content/gameContent.ts';
import { isUnique } from '../../sim/affixes.ts';
import { getItemDef } from '../../sim/items.ts';
import { make } from '../../workshopKit/pageParts.ts';
import { toTitle } from '../../workshop/catalogue.ts';
import { makeBarChart } from '../charts/barCharts.ts';
import type { Format } from '../charts/chartParts.ts';
import { makeFigure } from '../charts/chartParts.ts';
import { BUILDS } from '../expectedCurve.ts';
import type { GearMeasurements } from '../measurements.ts';
import type { NumbersView } from './sectionParts.ts';
import { BUILD_COLORS, formatGain, formatShare, makeGainCell } from './sectionParts.ts';

const PLACES: Readonly<Record<string, string>> = {
    ...{ weapon: 'Weapons', head: 'Head', torso: 'Torso', hands: 'Hands', waist: 'Waist' },
    ...{ legs: 'Legs', back: 'Back', feet: 'Feet and hooves' },
};
const formatNext: Format = (value) => `${value.toFixed(2)}×`;

/** What each base and each place to wear something is worth to the chosen players. */
export function makeItemSection(
    { address, nameOf }: NumbersView,
    { items, places, level, trying, lives }: GearMeasurements,
): HTMLElement {
    const { kind, build, enemies } = address;
    const color = BUILD_COLORS[build];
    const against = enemies === 5 ? 'five enemies' : 'one enemy';
    const who = `${nameOf(kind)}, ${BUILDS[build].name.toLowerCase()} players`;
    const placeNames = Object.keys(PLACES);
    const known = items
        .flatMap((item) => {
            const gain = item.gains[kind]?.[build];
            const def = getItemDef(content, item.kind);
            const type = isUnique(def)
                ? 'unique'
                : def.weapon
                  ? toTitle(def.weapon.kind).toLowerCase()
                  : '';
            return gain ? [{ item, gain, type, name: def.name }] : [];
        })
        .sort((a, b) => b.gain[enemies] - a.gain[enemies]);
    const weapons = makeBarChart({
        title: `Damage with each weapon, against ${against}, ${who}`,
        note: `The same players in the same fights, with two of it if it takes one hand and works in pairs. Without affixes, next to the average of all weapons, which is 1.`,
        idealName: 'Average weapon',
        format: formatNext,
        rows: known
            .filter(({ item }) => item.place === 'weapon')
            .map(({ item, gain, name, type }) => ({
                ...{ name, color, value: 1 + gain[enemies], ideal: 1 },
                more: [
                    { name: 'kind', value: type },
                    { name: 'of those who could wear it do', value: formatShare(item.wornBy) },
                ],
            })),
    });
    const slots = makeBarChart({
        title: `What everything worn in one place adds, ${BUILDS[build].name.toLowerCase()} players`,
        note: `Damage against ${against}, with what they wear there and with nothing. Bases and affixes count together.`,
        format: formatShare,
        rows: places
            .flatMap(({ place, gains }) => {
                const gain = gains[build];
                return gain ? [{ place, gain }] : [];
            })
            .sort((a, b) => b.gain[enemies] - a.gain[enemies])
            .map(({ place, gain }) => ({
                ...{ name: PLACES[place] ?? place, color, value: Math.max(0, gain[enemies]) },
                more: [{ name: 'longer to live', value: formatGain(gain.survival) }],
            })),
    });
    const head = [
        ...['Base', 'Kind', 'One enemy', 'Five enemies', 'Lasts longer'],
        ...['Worn by', 'Wearers deal, one', 'Wearers deal, five'],
    ];
    const rows = placeNames.flatMap((place) =>
        known
            .filter(({ item }) => item.place === place)
            .flatMap(({ item, gain, name, type }, index) => [
                ...(index === 0
                    ? [
                          make(
                              'tr',
                              { dataset: { first: 'true' } },
                              make('th', { colSpan: head.length }, PLACES[place] ?? place),
                          ),
                      ]
                    : []),
                make(
                    'tr',
                    {},
                    make('td', {}, name),
                    make('td', { className: 'part' }, type),
                    makeGainCell(gain[1], formatGain, color),
                    makeGainCell(gain[5], formatGain, color),
                    makeGainCell(gain.survival, formatGain, color),
                    makeGainCell(item.wornBy, formatShare),
                    makeGainCell(item.havingIt?.[1], formatGain),
                    makeGainCell(item.havingIt?.[5], formatGain),
                ),
            ]),
    );
    return make(
        'section',
        { id: 'items' },
        make('h2', {}, `Items at level ${level}`),
        weapons,
        slots,
        makeFigure(
            `Every base, ${who}`,
            `Next to the average of all that they could wear there, without affixes, tried by ${trying} players of all kinds. Then how many of those of all ${lives} players who could wear it do, and how much more they deal than others like them. A few players say little.`,
            make(
                'div',
                { className: 'plot' },
                make(
                    'table',
                    { className: 'worth' },
                    make('thead', {}, make('tr', {}, ...head.map((one) => make('th', {}, one)))),
                    make('tbody', {}, ...rows),
                ),
            ),
        ),
    );
}
