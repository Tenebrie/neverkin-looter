import { getMaxHealth } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import {
    getArmor,
    getBarrier,
    getBarrierPause,
    getMaxBarrier,
    getResistance,
    getResistanceLeft,
    reduceByArmor,
} from '../sim/defences.ts';
import { getSkillIn } from '../sim/skills.ts';
import type { PointStat } from '../sim/statPoints.ts';
import {
    countPoints,
    getCriticalChance,
    getCriticalDamage,
    getPointShare,
} from '../sim/statPoints.ts';
import type { StatName } from '../sim/stats.ts';
import {
    DAMAGE_TYPES,
    getAlignment,
    getStats,
    getWeapons,
    getWeaponSpeed,
    HARMFUL_TYPES,
    listSources,
    resistanceOf,
} from '../sim/stats.ts';
import type { Actor } from '../sim/world.ts';
import { createAlignmentBar, listShares } from './alignmentBar.ts';
import { create, css, markAsPanel } from './elements.ts';
import { appendKeywordText, getKeywords } from './keywords.ts';
import { formatStat, getStatName, getTypeName } from './statText.ts';

/** Hits that armor is shown against, small and large. */
const SAMPLE_HITS = [10, 40];

// Stats that are worth a line only when something gives them.
const MORE_OFFENCE: readonly Exclude<StatName, PointStat>[] = [
    ...DAMAGE_TYPES.map((type) => `${type}Increased` as const),
    ...DAMAGE_TYPES.map((type) => `${type}BuildUp` as const),
    'tempo',
];
const MORE_DEFENCE: readonly Exclude<StatName, PointStat>[] = [
    'barrierSooner',
    'naturalHealthRecovery',
    'fortitude',
    'naturalResistanceRecovery',
    'dodgeRecovery',
    'stealth',
];

const whole = (value: number) => `${Math.round(value)}`;
const round = (value: number) => Number(value.toFixed(1));
const percent = (share: number) => `${round(share * 100)}%`;

/** Beside the inventory: what everything worn adds up to, and what it means in a fight. */
export function createCharacterSheet(host: HTMLElement, content: Content) {
    const sheet = create('', host);
    sheet.id = 'character';
    sheet.dataset.ui = '';
    markAsPanel(sheet);
    sheet.hidden = true;
    // Its stats can be clicked to say what they mean.
    sheet.dataset.keywords = '';
    const keywords = getKeywords(content);
    let shown = '';

    const draw = (player: Actor) => {
        sheet.replaceChildren();
        const def = getActorDef(content, player);
        create('title', sheet, def.name ?? player.kind);
        const stats = getStats(content, player);
        const section = (name: string) => {
            create('heading', sheet, name);
            return create('lines', sheet);
        };
        const line = (parent: HTMLElement, label: string, value: string, note?: string) => {
            appendKeywordText(create('label', parent), label, keywords);
            create('value', parent, value);
            if (note !== undefined) appendKeywordText(create('note', parent), note, keywords);
        };

        const offence = section('Offence');
        const weapons = getWeapons(content, player);
        const flat = stats.attackDamage;
        const rolls = (
            weapons.length > 0 ? weapons.map(({ weapon }) => weapon.damage) : [{ min: 0, max: 0 }]
        ).map((damage) =>
            damage.min === damage.max
                ? whole(damage.min + flat)
                : `${whole(damage.min + flat)}–${whole(damage.max + flat)}`,
        );
        line(offence, 'Attack Damage', rolls.join(' / '));
        // That of their first skill, as two weapons that don't both fit it aren't faster than one.
        const speed = getWeaponSpeed(content, player, getSkillIn(content, player, 0));
        line(offence, 'Attack Speed', `${Math.round(speed * 100)}%`);
        line(offence, 'Spell Power', whole(stats.spellPower));
        /** Points and what they come to at the player's level, such as `18 (18%)`. */
        const inPoints = (stat: PointStat) =>
            `${round(countPoints(stats[stat]))} (${percent(getPointShare(content, player, stats[stat]))})`;
        line(
            offence,
            'Precision',
            inPoints('precision'),
            `${percent(getCriticalChance(content, player, stats))} chance of a critical hit`,
        );
        line(
            offence,
            'Ferocity',
            inPoints('ferocity'),
            `critical hits deal ${percent(getCriticalDamage(content, player, stats))} more`,
        );
        if (countPoints(stats.haste) !== 0) line(offence, 'Haste', inPoints('haste'));
        // One number for what all damage is multiplied by. Increases add up, and more damage multiplies.
        const more = listSources(content, player, 'moreDamage');
        const might = getPointShare(content, player, stats.might);
        if (might !== 0) line(offence, 'Might', inPoints('might'));
        if (might !== 0 || more.length > 0)
            line(
                offence,
                'Damage',
                formatStat('moreDamage', (1 + might) * (1 + stats.moreDamage) - 1),
                more.length > 0
                    ? [
                          `${formatStat('moreDamage', might)} from Might`,
                          ...more.map(
                              ({ name, value }) => `× ${Number((1 + value).toFixed(2))} ${name}`,
                          ),
                      ].join('\n')
                    : undefined,
            );
        for (const stat of MORE_OFFENCE)
            if (stats[stat] !== 0)
                line(offence, getStatName(content, stat), formatStat(stat, stats[stat]));

        createAlignmentBar(offence, content, listShares(getAlignment(content, player)));

        const defence = section('Defence');
        const maxHealth = getMaxHealth(content, player);
        line(defence, 'Health', `${whole(player.health)} / ${whole(maxHealth)}`);
        const armor = getArmor(content, player);
        line(
            defence,
            'Armor',
            whole(armor),
            armor > 0
                ? SAMPLE_HITS.map(
                      (hit) => `a hit of ${hit} → ${whole(reduceByArmor(armor, hit))}`,
                  ).join(', ')
                : undefined,
        );
        const maxBarrier = getMaxBarrier(content, player);
        if (maxBarrier > 0)
            line(
                defence,
                'Barrier',
                `${whole(getBarrier(content, player))} / ${whole(maxBarrier)}`,
                `fills up after ${whole(getBarrierPause(content, player))} s without a hit`,
            );
        if (countPoints(stats.healingPower) !== 0)
            line(defence, 'Healing Power', inPoints('healingPower'));
        if (stats.thorns !== 0)
            line(defence, 'Thorns', whole(stats.thorns), 'taken by whoever hits you in melee');
        // Everyone moves, so it is always there.
        line(defence, 'Movement Speed', formatStat('movementSpeed', stats.movementSpeed));
        for (const stat of MORE_DEFENCE)
            if (stats[stat] !== 0)
                line(defence, getStatName(content, stat), formatStat(stat, stats[stat]));

        const resisted = HARMFUL_TYPES.filter((type) => stats[resistanceOf(type)] !== 0);
        if (resisted.length === 0) return;
        const resistances = section('Resistances');
        for (const type of resisted) {
            const full = stats[resistanceOf(type)];
            const now = getResistance(content, player, type);
            const row = create('resistance', resistances);
            row.style.setProperty(
                '--main',
                css(content.damageTypes?.[type].theme.main ?? 0xffffff),
            );
            row.dataset.state = now < full - 0.05 ? 'worn' : 'whole';
            if (full >= 100) row.dataset.immune = now >= 100 ? 'yes' : 'broken';
            appendKeywordText(create('label', row), getTypeName(content, type), keywords);
            create(
                'value',
                row,
                now < full - 0.05 ? `${whole(now)}% of ${whole(full)}%` : `${whole(full)}%`,
            );
            const gauge = create('gauge', row);
            gauge.style.setProperty(
                '--part',
                `${Math.max(0, Math.min(1, now / Math.max(full, 100))) * 100}%`,
            );
            gauge.style.setProperty('--full', `${Math.min(1, full / Math.max(full, 100)) * 100}%`);
            create('note', row, `holds ${whole(getResistanceLeft(content, player, type))} more`);
        }
    };

    return {
        /** Cheap to call every frame. */
        show(player: Actor, isOpen: boolean): void {
            if (sheet.hidden === isOpen) sheet.hidden = !isOpen;
            if (!isOpen) return;
            // Redrawn only when something it shows has changed.
            const key = JSON.stringify([
                player.kind,
                Math.round(player.health),
                player.inventory?.worn,
                Object.keys(player.buffs),
                player.ablation,
                Math.round(player.barrier?.left ?? -1),
                // What conditions of affixes add, as they come and go.
                getStats(content, player),
            ]);
            if (key === shown) return;
            shown = key;
            draw(player);
        },
    };
}
