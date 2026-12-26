import { content } from '../../content/gameContent.ts';
import { getAffixDef } from '../../sim/affixes.ts';
import { make } from '../../workshop/pageParts.ts';
import type { BarRow } from '../charts/barCharts.ts';
import { makeBarChart } from '../charts/barCharts.ts';
import type { Format } from '../charts/chartParts.ts';
import { makeFigure } from '../charts/chartParts.ts';
import { BUILDS } from '../expectedCurve.ts';
import type { AffixGain, AffixMeasurements, MeasuredAffix } from '../measurements.ts';
import type { NumbersView } from './sectionParts.ts';
import { BUILD_COLORS } from './sectionParts.ts';

/** How many of the best show as bars. The table has all. */
const SHOWN = 20;

const formatShare: Format = (value) => {
    const percent = value * 100;
    const text = Math.abs(percent) < 9.95 ? percent.toFixed(1) : percent.toFixed(0);
    return `${Number(text) === 0 ? '0' : text.replace('-', '−')}%`;
};
const formatGain: Format = (value) =>
    `${value > 0 && formatShare(value) !== '0%' ? '+' : ''}${formatShare(value)}`;

/** What one of each affix is worth to the chosen players, the best first. */
export function makeAffixSection(
    { address }: NumbersView,
    { affixes, level, lives, trying }: AffixMeasurements,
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
    const sortBy = (part: keyof AffixGain) =>
        known.toSorted((one, other) => other.gain[part] - one.gain[part]);
    const makeBars = (title: string, note: string, part: keyof AffixGain) =>
        makeBarChart({
            ...{ title, note, format: formatShare },
            rows: sortBy(part)
                .filter(({ gain }) => gain[part] >= 0.005)
                .slice(0, SHOWN)
                .map(({ affix, gain }): BarRow => ({
                    ...{ name: nameOf(affix), color, value: gain[part] },
                    more: [
                        { name: 'rolled', value: `${affix.value}` },
                        { name: 'of all players wear it', value: formatShare(affix.wornBy) },
                    ],
                })),
        });
    const makeCell = (value: number | undefined, format: Format, isTinted = false) => {
        const cell = make('td', { className: 'number' }, value === undefined ? '–' : format(value));
        if (isTinted && value !== undefined && value > 0)
            cell.style.background = `color-mix(in srgb, ${color} ${Math.min(80, value * 600)}%, transparent)`;
        return cell;
    };
    const head = [
        ...['Affix', 'Kind', 'Rolled', 'One enemy', 'Five enemies', 'Lasts longer'],
        ...['Worn by', 'Wearers deal, one', 'Wearers deal, five'],
    ];
    const table = make(
        'table',
        { className: 'affix-worth' },
        make('thead', {}, make('tr', {}, ...head.map((one) => make('th', {}, one)))),
        make(
            'tbody',
            {},
            ...sortBy(enemies).map(({ affix, gain }) =>
                make(
                    'tr',
                    {},
                    make('th', {}, nameOf(affix)),
                    make('td', {}, getAffixDef(content, affix.id).kind),
                    makeCell(affix.value, String),
                    makeCell(gain[1], formatGain, true),
                    makeCell(gain[5], formatGain, true),
                    makeCell(gain.survival, formatGain, true),
                    makeCell(affix.wornBy, formatShare),
                    makeCell(affix.havingIt?.[1], formatGain),
                    makeCell(affix.havingIt?.[5], formatGain),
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
