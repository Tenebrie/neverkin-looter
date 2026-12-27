import { content } from '../../content/gameContent.ts';
import { getAffixDef } from '../../sim/affixes.ts';
import { make } from '../../workshopKit/pageParts.ts';
import { makeAffixCard, makeKnownName } from '../cards.ts';
import type { BarRow } from '../charts/barCharts.ts';
import { makeBarChart } from '../charts/barCharts.ts';
import { makeFigure } from '../charts/chartParts.ts';
import { BUILDS } from '../expectedCurve.ts';
import type { Gain, GearMeasurements, MeasuredAffix } from '../measurements.ts';
import type { NumbersView } from './sectionParts.ts';
import { BUILD_COLORS, formatGain, formatShare, makeGainCell } from './sectionParts.ts';

/** How many of the best show as bars. The table has all. */
const SHOWN = 20;

/** What one of each affix is worth to the chosen players, the best first. */
export function makeAffixSection(
    { address }: NumbersView,
    { affixes, level, lives, trying }: GearMeasurements,
): HTMLElement {
    const { build, enemies } = address;
    const color = BUILD_COLORS[build];
    const against = enemies === 5 ? 'five enemies' : 'one enemy';
    const players = `${BUILDS[build].name.toLowerCase()} players`;
    // The two versions for one hand and two have the same name.
    const nameOf = ({ id, name }: MeasuredAffix) =>
        affixes.some((other) => other.name === name && other.id !== id)
            ? `${name} (${id.endsWith('TwoHanded') ? 'two hands' : 'one hand'})`
            : name;
    const known = affixes.flatMap((affix) => {
        const gain = affix.gains[build];
        return gain ? [{ affix, gain }] : [];
    });
    const sortBy = (part: keyof Gain) =>
        known.toSorted((one, other) => other.gain[part] - one.gain[part]);
    const makeBars = (title: string, note: string, part: keyof Gain) =>
        makeBarChart({
            ...{ title, note, format: formatShare },
            rows: sortBy(part)
                .filter(({ gain }) => gain[part] >= 0.005)
                .slice(0, SHOWN)
                .map(({ affix, gain }): BarRow => ({
                    ...{ name: nameOf(affix), color, value: gain[part] },
                    card: makeAffixCard(affix, level),
                    more: [
                        { name: 'rolled', value: `${affix.value}` },
                        { name: 'of all players wear it', value: formatShare(affix.wornBy) },
                    ],
                })),
        });
    const head = [
        ...['Affix', 'Kind', 'Rolled', 'One enemy', 'Five enemies', 'Lasts longer'],
        ...['Worn by', 'Wearers deal, one', 'Wearers deal, five'],
    ];
    const table = make(
        'table',
        { className: 'worth' },
        make('thead', {}, make('tr', {}, ...head.map((one) => make('th', {}, one)))),
        make(
            'tbody',
            {},
            ...sortBy(enemies).map(({ affix, gain }) =>
                make(
                    'tr',
                    {},
                    make('th', {}, makeKnownName(nameOf(affix), makeAffixCard(affix, level))),
                    make('td', {}, getAffixDef(content, affix.id).kind),
                    makeGainCell(affix.value, String),
                    makeGainCell(gain[1], formatGain, color),
                    makeGainCell(gain[5], formatGain, color),
                    makeGainCell(gain.survival, formatGain, color),
                    makeGainCell(affix.wornBy, formatShare),
                    makeGainCell(affix.havingIt?.[1], formatGain),
                    makeGainCell(affix.havingIt?.[5], formatGain),
                ),
            ),
        ),
    );
    return make(
        'section',
        { id: 'affixes' },
        make('h2', {}, `Affixes at level ${level}`),
        makeBars(
            `More damage from one of each affix, against ${against}, ${players}`,
            'The same players in the same fights, with one of it and with none. A middling roll of T3. Conditions count for half.',
            enemies,
        ),
        makeBars(
            `Longer to live from one of each affix, ${players}`,
            'How much later an ideal mob kills them, without any healing.',
            'survival',
        ),
        makeFigure(
            'Every affix',
            `What one adds to the same player, tried by ${trying} players. Then how many of all ${lives} players wear it, and how much more those deal than the others of their class who want the same. That also counts whatever else they wear, and a few players say little. Healing, resistances, moving and whatever reacts to something aren’t measured, and show 0%.`,
            make('div', { className: 'plot' }, table),
        ),
    );
}
