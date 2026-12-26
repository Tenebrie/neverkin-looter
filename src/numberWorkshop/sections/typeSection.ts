import { content } from '../../content/gameContent.ts';
import { make } from '../../workshopKit/pageParts.ts';
import { makeStackChart } from '../charts/barCharts.ts';
import { formatTimes, makeFigure } from '../charts/chartParts.ts';
import type { DamageGroup } from '../damageSources.ts';
import {
    averageSources,
    DAMAGE_GROUP_NAMES,
    DAMAGE_GROUPS,
    DAMAGE_SOURCE_NAMES,
    DAMAGE_SOURCES,
    sumSources,
} from '../damageSources.ts';
import { BUILDS, getExpectedDamage } from '../expectedCurve.ts';
import type { GearMeasurements } from '../measurements.ts';
import type { NumbersView } from './sectionParts.ts';
import { findPlayer, formatGain, formatShare, isShown, makeGainCell } from './sectionParts.ts';

/** As in the game. Withering is as green as Nature there, and has a colour of its own here to tell them apart. */
function getColor(group: DamageGroup): string {
    if (group === 'other') return '#7c8296';
    if (group === 'withering') return '#a678e8';
    const { theme } = content.damageTypes[group];
    return `#${theme.main.toString(16).padStart(6, '0')}`;
}

/** Which types of damage are behind what players deal, and whether those who use one are better off. */
export function makeTypeSection(
    view: NumbersView,
    { types, lives, level }: GearMeasurements,
): HTMLElement {
    const { address, nameOf } = view;
    const { kind, build, enemies } = address;
    const against = enemies === 5 ? 'five enemies' : 'one enemy';
    const levels = (findPlayer(view, kind, build)?.levels ?? []).filter((one) =>
        isShown(view, one),
    );
    const chart = makeStackChart({
        title: `Where the damage of a ${nameOf(kind)} comes from, against ${against}, ${BUILDS[build].name.toLowerCase()} players`,
        note: 'The average of a few players at each level, as a multiple of what they should deal. Each type counts with the status that it leaves.',
        columnName: 'Level',
        columns: levels.map((one) => `${one.level}`),
        format: formatTimes,
        parts: DAMAGE_GROUP_NAMES.map((group) => ({
            name: DAMAGE_GROUPS[group],
            color: getColor(group),
            values: levels.map(
                (one) =>
                    sumSources(one.sources[enemies], group) / getExpectedDamage(enemies, one.level),
            ),
        })).filter(({ values }) => values.some((value) => value > 0)),
    });

    /** What everyone of the chosen kind deals on average at that level, split further. */
    const own = averageSources(
        levels.filter((one) => one.level === level).map(({ sources }) => sources[enemies]),
    );
    const all = sumSources(own);
    const rows = types
        .toSorted((a, b) => b.share[enemies] - a.share[enemies])
        .flatMap(({ group, share, usedBy, havingIt }) => {
            const key = make('i', { className: 'type' });
            key.style.background = getColor(group);
            const sources = DAMAGE_SOURCE_NAMES.filter(
                (source) => DAMAGE_SOURCES[source].group === group && own[source] !== undefined,
            );
            return [
                make(
                    'tr',
                    {},
                    make('th', {}, key, DAMAGE_GROUPS[group]),
                    makeGainCell(usedBy, formatShare),
                    makeGainCell(share[1], formatShare),
                    makeGainCell(share[5], formatShare),
                    makeGainCell(havingIt?.[1], formatGain, getColor(group)),
                    makeGainCell(havingIt?.[5], formatGain, getColor(group)),
                    makeGainCell(sumSources(own, group) / all, formatShare),
                ),
                ...(sources.length > 1
                    ? sources.map((source) =>
                          make(
                              'tr',
                              { className: 'part' },
                              make('td', {}, `– ${DAMAGE_SOURCES[source].name}`),
                              ...Array.from({ length: 5 }, () => make('td')),
                              makeGainCell((own[source] ?? 0) / all, formatShare),
                          ),
                      )
                    : []),
            ];
        });
    const head = [
        ...['Type', 'Used by', 'Of all damage, one', 'Of all damage, five'],
        ...['Users deal, one', 'Users deal, five', `A ${nameOf(kind)}, ${BUILDS[build].name}`],
    ];
    return make(
        'section',
        { id: 'types' },
        make('h2', {}, 'Types of damage'),
        chart,
        makeFigure(
            `Which types are popular and which are strong at level ${level}`,
            `All ${lives} players of every class. Someone uses a type if it is at least a tenth of their damage. “Users deal” is how much more they deal than others of their class who want the same. The last column is the class and the players chosen above, against ${against}.`,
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
