import { getMaxHealth, getWalkPace } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import {
    countEvasion,
    getArmor,
    getBarrierFading,
    getEvasionCharges,
    getEvasionSeconds,
    getMaxEvasionCharges,
    getResistance,
    getResistanceFactor,
    getResistanceLeft,
    getSettledBarrier,
    reduceByArmor,
} from '../sim/defences.ts';
import { getLevel } from '../sim/levels.ts';
import { getListedSkill, listVariationsInTurn } from '../sim/skills.ts';
import type { PointStat } from '../sim/statPoints.ts';
import {
    countPoints,
    getCriticalChance,
    getCriticalDamage,
    getPointShare,
} from '../sim/statPoints.ts';
import {
    getBodyHealth,
    getStats,
    getWeapons,
    getWeaponSpeed,
    HARMFUL_TYPES,
    listAlignments,
    listSources,
    resistanceOf,
} from '../sim/stats.ts';
import type { StatName } from '../sim/stats.ts';
import type { Actor } from '../sim/world.ts';
import { createAlignmentBar, hasSameShares, listShares } from './alignmentBar.ts';
import { create, css, markAsPanel } from './elements.ts';
import { appendKeywordText, getKeywords } from './keywords.ts';
import { MORE_DEFENCE, MORE_OFFENCE } from './statOrder.ts';
import { formatStat, getStatName, getTypeName } from './statText.ts';

/** Hits that armor is shown against, small and large. */
const SAMPLE_HITS = [10, 40];

/** In the order of a body's slots. */
const HANDS = ['Main Hand', 'Off Hand'];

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

        const offence = section('Offense');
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
        // That of their first skill, with either weapon if it goes by the one whose turn it is.
        const first = getListedSkill(content, player, 0);
        const inTurn = first === undefined ? [] : listVariationsInTurn(content, player, first);
        const speeds = [0, 1].map((turn) => {
            const speed = getWeaponSpeed(content, player, inTurn[turn % inTurn.length], turn);
            return `${Math.round(speed * 100)}%`;
        });
        line(offence, 'Attack Speed', [...new Set(speeds)].join(' / '));
        line(offence, 'Spell Power', whole(stats.spellPower));
        /** Points and what they come to at the player's level, such as `18 (18%)`. */
        const inPoints = (stat: PointStat) =>
            `${round(countPoints(stats[stat]))} (${percent(getPointShare(content, player, stats[stat]))})`;
        // These are there at nothing too, so that players know of them and the sheet keeps its shape.
        line(offence, 'Might', inPoints('might'));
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
            `Critical hits deal ${percent(getCriticalDamage(content, player, stats))} more`,
        );
        line(offence, 'Haste', inPoints('haste'));
        line(offence, 'Tempo', inPoints('tempo'));
        // One number for what all damage is multiplied by, where might alone doesn't say it. Increases add
        // up, and more damage multiplies.
        const more = listSources(content, player, 'moreDamage');
        const might = getPointShare(content, player, stats.might);
        if (more.length > 0)
            line(
                offence,
                'Damage',
                formatStat('moreDamage', (1 + might) * (1 + stats.moreDamage) - 1),
                [
                    `${formatStat('moreDamage', might)} from Might`,
                    ...more.map(({ name, value }) => `× ${Number((1 + value).toFixed(2))} ${name}`),
                ].join('\n'),
            );
        for (const stat of MORE_OFFENCE)
            if (stats[stat] !== 0)
                line(offence, getStatName(content, stat), formatStat(stat, stats[stat]));

        // Both hands in one, for as long as they are alike.
        const hands = listAlignments(content, player).map(listShares);
        const [main = [], ...others] = hands;
        if (others.every((other) => hasSameShares(main, other)))
            createAlignmentBar(offence, content, main);
        else
            for (const [hand, shares] of hands.entries()) {
                create('hand', offence, `${HANDS[hand] ?? 'Other'} alignment`);
                createAlignmentBar(offence, content, shares);
            }

        const defence = section('Defense');
        const maxHealth = getMaxHealth(content, player);
        const level = getLevel(content, player);
        line(
            defence,
            'Health',
            `${whole(player.health)} / ${whole(maxHealth)}`,
            // At the first, there is nothing to tell apart yet.
            level > 1 ? `${whole(getBodyHealth(content, player))} from level ${level}` : undefined,
        );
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
        const charges = getMaxEvasionCharges(content, player);
        if (charges > 0)
            line(
                defence,
                'Evasion',
                whole(stats.evasion),
                `${getEvasionCharges(content, player)} / ${charges} [[evasion charges]], regain one every ${round(getEvasionSeconds(content, player))} s\n` +
                    (stats.evasionThreshold > 0
                        ? `hits below ${whole(stats.evasionThreshold)} use none\n`
                        : '') +
                    'with all charges, ' +
                    SAMPLE_HITS.map((hit) => {
                        const { evaded } = countEvasion(stats, charges, hit);
                        return `a hit of ${hit} → ${whole(hit - evaded)}`;
                    }).join(', '),
            );
        const settled = getSettledBarrier(content, player);
        const { barrier = 0 } = player;
        if (settled > 0 || barrier > 0)
            line(
                defence,
                'Barrier',
                whole(barrier),
                settled > 0
                    ? `settles at ${whole(settled)}, from 0 to half of that in ${round(Math.LN2 / getBarrierFading(content, player))} s`
                    : 'fades to 0, as your items give none',
            );
        if (countPoints(stats.healingPower) !== 0)
            line(defence, 'Healing Power', inPoints('healingPower'));
        if (stats.thorns !== 0)
            line(defence, 'Thorns', whole(stats.thorns), 'taken by whoever hits you in melee');
        // As it is right now, such as half of it during an attack.
        line(defence, 'Move Speed', `${Math.round(getWalkPace(content, player, 'now') * 100)}%`);
        const resisted = HARMFUL_TYPES.filter((type) => stats[resistanceOf(type)] !== 0);
        /** What some come to, for those whose number alone doesn't say it. */
        const notes: Partial<Record<StatName, string>> = {
            fortitude:
                resisted.length > 0
                    ? `resistances wear down by 1% for every ${round(getResistanceFactor(content, player))} damage they take off`
                    : 'does nothing without resistance',
            ...(settled === 0 && { barrierRetention: 'does nothing without barrier' }),
            ...(charges === 0 && {
                evasionCharges: 'do nothing without evasion',
                evasionRecovery: 'does nothing without evasion',
                evasionThreshold: 'does nothing without evasion',
            }),
        };
        // The lines about evasion and the barrier have all of these.
        const said: readonly StatName[] = [
            ...(charges > 0
                ? (['evasionCharges', 'evasionRecovery', 'evasionThreshold'] as const)
                : []),
            ...(settled > 0 ? (['barrierRetention'] as const) : []),
        ];
        for (const stat of MORE_DEFENCE)
            if (stats[stat] !== 0 && !said.includes(stat))
                line(
                    defence,
                    getStatName(content, stat),
                    formatStat(stat, stats[stat]),
                    notes[stat],
                );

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
                now < full - 0.05 ? `${whole(now)} / ${whole(full)}%` : `${whole(full)}%`,
            );
            const gauge = create('gauge', row);
            gauge.style.setProperty(
                '--part',
                `${Math.max(0, Math.min(1, now / Math.max(full, 100))) * 100}%`,
            );
            gauge.style.setProperty('--full', `${Math.min(1, full / Math.max(full, 100)) * 100}%`);
            create(
                'note',
                row,
                `takes off ${whole(getResistanceLeft(content, player, type))} more damage`,
            );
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
                player.evasion?.spent,
                Math.round(getWalkPace(content, player, 'now') * 100),
                Math.round(player.barrier ?? 0),
                // What conditions of affixes add, as they come and go.
                getStats(content, player),
            ]);
            if (key === shown) return;
            shown = key;
            draw(player);
        },
    };
}
