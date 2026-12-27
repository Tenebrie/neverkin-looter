import { content } from '../../content/gameContent.ts';
import type { SkillName } from '../../sim/names.ts';
import { getSkillDef } from '../../sim/content.ts';
import { make, makeChoices } from '../../workshopKit/pageParts.ts';
import { makeSkillCard } from '../cards.ts';
import { makeBarChart } from '../charts/barCharts.ts';
import { formatAmount } from '../charts/chartParts.ts';
import { makeHeatTable } from '../charts/heatTable.ts';
import { makeLineChart } from '../charts/lineChart.ts';
import {
    BAND,
    BUILDS,
    FIVE_ENEMIES_FACTOR,
    getExpectedDamage,
    SECONDS_TO_DIE,
} from '../expectedCurve.ts';
import type { Spread } from '../measurements.ts';
import type { Stretch } from '../numbersAddress.ts';
import { STRETCHES } from '../numbersAddress.ts';
import type { NumbersView } from './sectionParts.ts';
import { CLASS_COLORS, isShown } from './sectionParts.ts';

const STRETCH_NAMES: Readonly<Record<Stretch, string>> = {
    average: 'On average',
    bestFive: 'Best 5 s',
    bestSecond: 'Best 1 s',
};
const BAND_NAME = `Fine: half to ${BAND.most}× of it`;

const toPoint = (level: number, { low, typical, high, most }: Spread) => ({
    ...{ level, value: typical, luckiest: most },
    range: { low, high },
});

/** What players deal and how long they last, next to what they should. */
export function makeDamageSection(view: NumbersView): HTMLElement {
    const { measurements, address, go, nameOf } = view;
    const { players, starts, today } = measurements;
    const { enemies, build, stretch, beyond } = address;
    const against = enemies === 5 ? 'five enemies' : 'one enemy';
    const shown = players.map((player) => ({
        ...player,
        levels: player.levels.filter((one) => isShown(view, one)),
    }));
    const levels = shown[0]?.levels.map(({ level }) => level) ?? [];

    const heat = makeHeatTable(
        `How far everyone is from the curve, against ${against}`,
        `Damage per second as a multiple of what it should be at that level. ▲ is above ${BAND.most}×, ▲▲ is ${BAND.broken}× or more, and ▼ is below half.`,
        levels,
        shown.map((player) => ({
            group: nameOf(player.kind),
            name: BUILDS[player.build].name,
            times: player.levels.map(
                ({ level, damage }) =>
                    damage[enemies].average.typical / getExpectedDamage(enemies, level),
            ),
        })),
    );
    const ofBuild = shown.filter((player) => player.build === build);
    const line = makeLineChart({
        title: `Damage per second against ${against}, ${BUILDS[build].name.toLowerCase()} players`,
        note: `Builders and spenders in turns, without cooldowns. The shade around each line is where eight in ten players are.`,
        scale: 'log',
        lines: ofBuild.map((player) => ({
            name: nameOf(player.kind),
            color: CLASS_COLORS[player.kind] ?? 'var(--ink)',
            points: player.levels.map(({ level, damage }) =>
                toPoint(level, damage[enemies][stretch]),
            ),
        })),
        ideal: {
            name: 'Ideal curve',
            at: (level) => getExpectedDamage(enemies, level),
            band: { ...BAND, name: BAND_NAME },
        },
        ...(beyond && { today: today.riftLevel }),
    });
    line.querySelector('figcaption')?.append(
        makeChoices(
            'Stretch',
            STRETCHES,
            (one) => one === stretch,
            (one) => go({ stretch: one }),
            (one) => STRETCH_NAMES[one],
        ),
    );

    const start = makeBarChart({
        title: `Level 1 with starting gear, against ${against}`,
        note: `Damage per second of each basic skill alone, and of both in turns.${enemies === 5 ? ` Five enemies should make it ${FIVE_ENEMIES_FACTOR}× as much.` : ''}`,
        idealName: 'Ideal',
        rows: starts.flatMap(({ kind, builder, spender, building, damage, secondsToDie }) => {
            const color = CLASS_COLORS[kind] ?? 'var(--ink)';
            const { both, ...alone } = damage[enemies];
            const ideal = (part: 'builder' | 'spender' | 'both') =>
                getExpectedDamage(enemies, 1, part);
            const nameSkill = (skill: SkillName) => ({
                name: getSkillDef(content, skill).name ?? skill,
                card: makeSkillCard(kind, skill),
            });
            const more = [
                { name: 'best 5 s', value: formatAmount(both.bestFive) },
                { name: 'best 1 s', value: formatAmount(both.bestSecond) },
                { name: 'of the time building', value: `${Math.round(building * 100)}%` },
                { name: 'to die to an ideal mob', value: `${formatAmount(secondsToDie)} s` },
            ];
            return [
                {
                    ...{ group: nameOf(kind), ...nameSkill(builder), color },
                    ...{ value: alone.builder, ideal: ideal('builder') },
                },
                {
                    ...nameSkill(spender),
                    color,
                    value: alone.spender,
                    ideal: ideal('spender'),
                },
                { name: 'Both', color, value: both.average, ideal: ideal('both'), more },
            ];
        }),
    });
    const lasting = makeLineChart({
        title: `Seconds until an ideal mob of their level kills them, ${BUILDS[build].name.toLowerCase()} players`,
        note: 'Standing still, with armor, barrier and health, but without any healing, resistances or thorns.',
        scale: 'linear',
        lines: ofBuild.map((player) => ({
            name: nameOf(player.kind),
            color: CLASS_COLORS[player.kind] ?? 'var(--ink)',
            points: player.levels.map(({ level, secondsToDie }) => toPoint(level, secondsToDie)),
        })),
        ideal: { name: `Ideal: ${SECONDS_TO_DIE} s`, at: () => SECONDS_TO_DIE },
        ...(beyond && { today: today.riftLevel }),
    });
    return make('section', { id: 'damage' }, make('h2', {}, 'Fights'), heat, line, start, lasting);
}
