import { formatStat, getStatName } from '../../client/statText.ts';
import { findStatRank } from '../../client/statOrder.ts';
import { content } from '../../content/gameContent.ts';
import { getPowerFactor } from '../../sim/powerCurve.ts';
import type { StatName } from '../../sim/stats.ts';
import { make, makeChoices } from '../../workshopKit/pageParts.ts';
import { makeFigure, makeLegend } from '../charts/chartParts.ts';
import { makeLineChart } from '../charts/lineChart.ts';
import type { Build } from '../expectedCurve.ts';
import { BUILD_NAMES, BUILDS, getExpected, IDEAL_PLAYER } from '../expectedCurve.ts';
import { getRiftsForLevel } from '../../content/levelPace.ts';
import { powerWorth } from '../../content/powerWorth.ts';
import type { GearAtLevel, GearStat } from '../measurements.ts';
import type { NumbersView } from './sectionParts.ts';
import { BUILD_COLORS, findPlayer, isShown } from './sectionParts.ts';

/** What gear should come to for someone who has a share of the power that everyone gets. */
const IDEALS: Partial<Record<GearStat, (build: Build, level: number) => number>> = {
    attackWithWeapon: (build, level) =>
        getExpected(IDEAL_PLAYER.power * BUILDS[build].attack, level),
    spellPower: (build, level) =>
        getExpected((IDEAL_PLAYER.power * BUILDS[build].spell) / powerWorth.spell, level),
    maxHealth: (_, level) => getExpected(IDEAL_PLAYER.health, level),
};

const NAMES: Partial<Record<GearStat, string>> = {
    attackWithWeapon: 'Attack Damage with the weapon',
    maxHealth: 'Health in all',
    weaponSpeedNow: 'Attacks per second, bare hands being 1',
};
const nameStat = (stat: GearStat) =>
    // Without the brackets of keywords, as nothing explains them here.
    (NAMES[stat] ?? getStatName(content, stat as StatName)).replaceAll(/\[\[|\]\]/g, '');

/** Those that the others already include. */
const INCLUDED: readonly GearStat[] = ['attackDamage', 'health', 'weaponSpeed'];

/** The stats whose growth is worth a picture. */
const PICTURED: readonly GearStat[] = [
    ...(['attackWithWeapon', 'spellPower', 'weaponSpeedNow', 'moreDamage'] as const),
    ...(['might', 'precision', 'ferocity', 'haste'] as const),
    ...(['maxHealth', 'armor', 'evasion', 'barrier', 'thorns'] as const),
];

const formatTenths = (value: number): string => (Math.round(value * 10) / 10).toLocaleString('en');
const FORMATS: Partial<Record<GearStat, (value: number) => string>> = {
    ...{ attackWithWeapon: formatTenths, maxHealth: formatTenths },
    weaponSpeedNow: (value) => value.toFixed(2),
};
const formatGear = (stat: GearStat, value: number): string =>
    (FORMATS[stat] ?? ((one: number) => formatStat(stat as StatName, one).replace('+', '')))(value);
/** Nothing for what is too little to show. */
function formatBump(stat: GearStat, value: number): string {
    const text = formatGear(stat, Math.abs(value));
    return Number.parseFloat(text) === 0 ? '' : `${value < 0 ? '−' : '+'}${text}`;
}

const rankStat = (stat: GearStat): number => {
    const own = (Object.keys(NAMES) as GearStat[]).indexOf(stat);
    return own >= 0 ? own - 10 : (findStatRank(stat as StatName) ?? 1000);
};

/** Everything that is worn at a level, and what one rift of it adds. */
function makeGearTable(view: NumbersView, all: readonly (readonly [Build, GearAtLevel])[]) {
    const { address, go } = view;
    const level = all[0]?.[1].level ?? 1;
    const next = (at: (level: number) => number) =>
        // Levels take whole numbers, and a rift is only a part of one.
        at(level) * (getPowerFactor(1 + 1 / getRiftsForLevel(level)) - 1);
    const stats = [
        ...new Set(all.flatMap(([, { stats, perRift }]) => Object.keys({ ...stats, ...perRift }))),
    ] as GearStat[];
    const rows = stats
        .filter((stat) => !INCLUDED.includes(stat))
        .sort((a, b) => rankStat(a) - rankStat(b))
        .map((stat) =>
            make(
                'tr',
                {},
                make('th', {}, nameStat(stat)),
                ...all.flatMap(([build, { stats: worn, perRift }]) => {
                    const ideal = IDEALS[stat];
                    const should = ideal && next((at) => ideal(build, at));
                    return [
                        make('td', { className: 'number' }, formatGear(stat, worn[stat] ?? 0)),
                        make('td', { className: 'number' }, formatBump(stat, perRift[stat] ?? 0)),
                        make(
                            'td',
                            { className: 'number caption' },
                            should === undefined ? '' : formatBump(stat, should),
                        ),
                    ];
                }),
            ),
        );
    const levels = (findPlayer(view, address.kind, 'hybrid')?.gear ?? [])
        .filter((one) => isShown(view, one))
        .map((one) => one.level);
    return makeFigure(
        `What one rift adds at level ${level}`,
        'What players wear when they reach the level, what a rift of it adds on average, and what it should add where the curve says so. What only holds sometimes counts for half.',
        makeChoices(
            'Level',
            levels,
            (one) => one === level,
            (one) => go({ gearLevel: one }),
        ),
        make(
            'table',
            { className: 'gear' },
            make(
                'thead',
                {},
                make(
                    'tr',
                    {},
                    make('th', {}, ''),
                    ...all.map(([build]) =>
                        make('th', { colSpan: 3, className: 'build' }, BUILDS[build].name),
                    ),
                ),
                make(
                    'tr',
                    { className: 'caption' },
                    make('th', {}, ''),
                    ...all.flatMap(() =>
                        ['worn', 'a rift', 'ideal'].map((one) =>
                            make('th', { className: 'number' }, one),
                        ),
                    ),
                ),
            ),
            make('tbody', {}, ...rows),
        ),
    );
}

/** What players wear, by what they prefer. */
export function makeGearSection(view: NumbersView): HTMLElement {
    const { address, measurements, nameOf } = view;
    const { kind, beyond, gearLevel } = address;
    const gear = BUILD_NAMES.map((build) => ({
        build,
        levels: (findPlayer(view, kind, build)?.gear ?? []).filter((one) => isShown(view, one)),
    }));
    const pictures = PICTURED.map((stat) => {
        const ideal = IDEALS[stat];
        // Only what is the same for everyone fits in one line. The table has the others.
        const isShared =
            ideal && BUILD_NAMES.every((build) => ideal(build, 1) === ideal('hybrid', 1));
        const pure: Build = stat === 'spellPower' ? 'spell' : 'attack';
        return makeLineChart({
            title: nameStat(stat),
            note: '',
            size: 'small',
            scale: 'linear',
            format: (value) => formatGear(stat, value),
            lines: gear.map(({ build, levels }) => ({
                name: BUILDS[build].name,
                color: BUILD_COLORS[build],
                points: levels.map(({ level, stats }) => ({ level, value: stats[stat] ?? 0 })),
            })),
            ...(ideal && {
                ideal: {
                    name: isShared ? 'Ideal' : `Ideal, ${BUILDS[pure].name.toLowerCase()} players`,
                    at: (level: number) => ideal(isShared ? 'hybrid' : pure, level),
                },
            }),
            ...(beyond && { today: measurements.today.riftLevel }),
        });
    });
    const listed = gear.flatMap(({ build, levels }) => {
        const here = levels.find(({ level }) => level === gearLevel) ?? levels[0];
        return here ? [[build, here] as const] : [];
    });
    return make(
        'section',
        { id: 'gear' },
        make('h2', {}, `Gear of a ${nameOf(kind)}`),
        makeFigure(
            'What they wear at each level',
            'Everyone puts on whatever is better for what they want: damage first, and then what keeps them alive.',
            makeLegend([
                ...BUILD_NAMES.map((build) => ({
                    ...{ name: BUILDS[build].name, color: BUILD_COLORS[build] },
                    mark: 'line' as const,
                })),
                {
                    name: 'Ideal, for whoever wants only that',
                    color: 'var(--quiet)',
                    mark: 'dashes' as const,
                },
            ]),
            make('div', { className: 'pictures' }, ...pictures),
        ),
        makeGearTable(view, listed),
    );
}
