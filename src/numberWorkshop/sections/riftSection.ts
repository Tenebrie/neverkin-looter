import { content } from '../../content/gameContent.ts';
import type { Rarity } from '../../sim/affixes.ts';
import { getActorDefOfKind } from '../../sim/content.ts';
import { make } from '../../workshopKit/pageParts.ts';
import { makeBarChart, makeStackChart } from '../charts/barCharts.ts';
import { formatAmount, formatTimes } from '../charts/chartParts.ts';
import { makeLineChart } from '../charts/lineChart.ts';
import { BUILD_NAMES, BUILDS, IDEAL_MOB } from '../expectedCurve.ts';
import { getRiftsForLevel, getRiftsUntil } from '../../content/levelPace.ts';
import type { NumbersView } from './sectionParts.ts';
import { BUILD_COLORS, findPlayer, isShown, ONLY_COLOR } from './sectionParts.ts';

const RARITY_COLORS: Readonly<Record<Rarity, string>> = {
    common: '#8d93a8',
    magic: 'var(--magic)',
    rare: 'var(--rare)',
    legendary: 'var(--legendary)',
};

/** What a rift gives, how fast levels go, and who lives there. */
export function makeRiftSection(view: NumbersView): HTMLElement {
    const { measurements, address, nameOf } = view;
    const { rifts, today, monsters } = measurements;
    const loot = makeStackChart({
        title: 'Items in one rift',
        note: 'For a player who is there alone, kills everything and opens every chest. Mementos come on top.',
        columnName: 'Rift level',
        columns: rifts.map(({ level }) => `${level}`),
        parts: (Object.keys(RARITY_COLORS) as Rarity[]).map((rarity) => ({
            name: rarity,
            color: RARITY_COLORS[rarity],
            values: rifts.map(({ items }) => items[rarity]),
        })),
    });
    const worn = makeLineChart({
        title: `Items worth wearing from one rift, for a ${nameOf(address.kind)}`,
        note: 'How many of them end up on the player. The rest is for the shops.',
        scale: 'linear',
        lines: BUILD_NAMES.map((build) => ({
            name: BUILDS[build].name,
            color: BUILD_COLORS[build],
            points: (findPlayer(view, address.kind, build)?.gear ?? [])
                .filter((one) => isShown(view, one))
                .flatMap(({ level, worn: value }) =>
                    value === undefined ? [] : [{ level, value }],
                ),
        })),
        ...(address.beyond && { today: today.riftLevel }),
    });
    const experienceOf = (level: number) =>
        rifts.find((rift) => rift.level === Math.min(level, rifts.length))?.experience ?? 1;
    const riftsToday = today.thresholds.map((from, index) => {
        const level = index + 1;
        return (from - (today.thresholds[index - 1] ?? 0)) / experienceOf(level);
    });
    const pace = makeBarChart({
        title: 'Rifts to gain each level',
        note: `${formatAmount(getRiftsForLevel(1))} of a rift for the first level, and the same ${getRiftsForLevel(10)} from level 10 on, so that level 10 comes after ${formatAmount(getRiftsUntil(10))} rifts. The game has levels up to ${today.playerLevel} today.`,
        idealName: 'Ideal',
        rows: Array.from({ length: today.riftLevel }, (_, index) => ({
            name: `Level ${index + 1} to ${index + 2}`,
            color: ONLY_COLOR,
            value: riftsToday[index],
            ideal: getRiftsForLevel(index + 1),
        })),
    });
    // Next to a boss, all others would look the same.
    const isBoss = ({ kind }: { kind: string }) => getActorDefOfKind(content, kind).loot === 'boss';
    const bosses = monsters.filter(isBoss);
    const ordinary = monsters
        .filter((one) => !isBoss(one))
        .sort((one, other) => one.health - other.health);
    const describeBosses = (read: (one: (typeof monsters)[number]) => number) =>
        bosses
            .map((one) => ` ${nameOf(one.kind)}, a boss, comes to ${formatTimes(read(one))}.`)
            .join('');
    const makeMonsters = (
        title: string,
        note: string,
        read: (one: (typeof monsters)[number]) => number,
    ) =>
        makeBarChart({
            ...{ title, note: note + describeBosses(read), format: formatTimes },
            idealName: 'The ideal mob',
            rows: ordinary.map((one) => ({
                ...{ name: nameOf(one.kind), color: ONLY_COLOR, value: read(one), ideal: 1 },
                more: [
                    { name: 'health', value: formatAmount(one.health) },
                    { name: 'damage per second', value: formatAmount(one.damagePerSecond) },
                    { name: 'in a unit', value: formatAmount(one.unit) },
                ],
            })),
        });
    return make(
        'section',
        { id: 'rifts' },
        make('h2', {}, 'Rifts'),
        ...[loot, worn, pace],
        make(
            'div',
            { className: 'side-by-side' },
            makeMonsters(
                'Health of each monster',
                `Alone, in ideal mobs of ${IDEAL_MOB.health} health, at level 1.`,
                ({ health }) => health / IDEAL_MOB.health,
            ),
            makeMonsters(
                'Damage of each monster',
                `Per second to someone who stands still in front of it, in ideal mobs of ${IDEAL_MOB.damagePerSecond}.`,
                ({ damagePerSecond }) => damagePerSecond / IDEAL_MOB.damagePerSecond,
            ),
        ),
    );
}
