import { describe, expect, it } from 'vitest';
import type { TriedAttack } from '../../tests/support/tryAttack.ts';
import { listMonsterSkills, tryAttack } from '../../tests/support/tryAttack.ts';
import type { ActorDef, BuffDef, SkillDef } from '../sim/api.ts';
import { TYPICAL_HEALTH } from './auctionRules.ts';
import { difficulties } from './difficulties.ts';
import { eliteBuffs } from './eliteModifiers.ts';
import { content } from './gameContent.ts';
import { rift } from './riftContent.ts';
import { getLostPower } from './riftPower.ts';
import {
    countGoingEasy,
    getWarnedDamage,
    IN_PASSING,
    LEAST_OPENING,
    MOST_AT_ONCE,
    MOST_TOGETHER,
} from './warnedAttacks.ts';

/** The least that a warned attack takes, as a share of what the shortest warning allows, or else nobody would mind it. */
const LEAST_SHARE = 0.9;
/** What lands within so many seconds comes together: nobody heals in between. */
const TOGETHER = 2.05;
/** Without a warning, nothing takes more than this. */
const MOST_UNWARNED = 10;

const getSkill = (name: string): SkillDef => content.skills[name as 'claw'];
const getActor = (kind: string): ActorDef => content.actors[kind as 'brute'];
const dealsDamage = (skill: SkillDef) =>
    (skill.values?.damage ?? 0) > 0 || skill.dealsInAll !== undefined;

/** What monsters do themselves, and what elite modifiers do for any of them. */
const own = listMonsterSkills(content).filter(({ skill }) => dealsDamage(getSkill(skill)));
const cast = Object.values<BuffDef>(eliteBuffs)
    .flatMap(({ casts, castsOnDeath }) => [casts?.skill ?? [], castsOnDeath ?? []].flat())
    .filter((skill) => dealsDamage(getSkill(skill)));
const warned = own.filter(({ skill }) => getSkill(skill).isWarned);

/** The most that any hits within `TOGETHER` come to. */
const sumTogether = ({ hits }: TriedAttack): number =>
    Math.max(
        ...hits.map(({ at }) =>
            hits
                .filter((one) => one.at >= at && one.at < at + TOGETHER)
                .reduce((sum, { amount }) => sum + amount, 0),
        ),
    );

describe('every attack of a monster', () => {
    it('either warns or hardly hurts', async () => {
        expect(warned.length).toBeGreaterThan(5);
        for (const skill of [...own.map((one) => one.skill), ...cast]) {
            const { isWarned = false, vfx } = getSkill(skill);
            expect(isWarned, `${skill} is a basic attack or a warned one`).toBe(!vfx?.isSudden);
        }
        for (const { kind, skill } of own.filter((one) => !getSkill(one.skill).isWarned)) {
            const { hits } = await tryAttack(content, kind, skill);
            for (const { amount } of hits)
                expect(amount, `${skill} of a ${kind}`).toBeLessThanOrEqual(MOST_UNWARNED);
        }
    });

    it.each(warned)('takes what its warning allows: $skill of a $kind', async ({ kind, skill }) => {
        const tried = await tryAttack(content, kind, skill);
        const { windup, recovery } = getSkill(skill);
        const how = {
            ofBoss: getActor(kind).title !== undefined,
            inPassing: windup + recovery < LEAST_OPENING,
        };
        expect(tried.hits.length).toBeGreaterThan(0);
        for (const { amount, warned: seconds } of tried.hits) {
            // It takes effect in the tick after.
            const allowed = getWarnedDamage(Math.max(0.8, seconds + 0.02), how);
            expect(seconds).toBeGreaterThan(0.75);
            expect(amount).toBeLessThanOrEqual(allowed);
        }
        expect(sumTogether(tried)).toBeLessThanOrEqual(MOST_TOGETHER);
        const least = getWarnedDamage(0.8, { inPassing: how.inPassing });
        expect(tried.dealt).toBeGreaterThanOrEqual(least * LEAST_SHARE);
    });

    it.each(cast)('takes what its warning allows, also from an elite: %s', async (skill) => {
        const { delay = 0 } = getSkill(skill).values ?? {};
        for (const kind of ['grunt', 'runt']) {
            const tried = await tryAttack(content, kind, skill, {});
            for (const { amount, warned: seconds } of tried.hits) {
                expect(seconds).toBeGreaterThan(delay - 0.05);
                expect(amount).toBeLessThanOrEqual(getWarnedDamage(seconds + 0.02));
            }
        }
    });
});

describe('what a warning allows', () => {
    it('grows with its length, and beyond half only for bosses', () => {
        expect(getWarnedDamage(0.8)).toBe(33);
        expect(getWarnedDamage(1)).toBe(40);
        expect(getWarnedDamage(1.3)).toBe(50);
        expect(getWarnedDamage(3)).toBe(50);
        expect(getWarnedDamage(1.5, { ofBoss: true })).toBe(57);
        expect(getWarnedDamage(3, { ofBoss: true })).toBe(70);
    });

    it('is half for what someone does in passing, and shared by what comes several times', () => {
        expect(getWarnedDamage(1, { inPassing: true })).toBe(20);
        expect(getWarnedDamage(2, { ofBoss: true, times: 3 })).toBe(30);
        expect(() => getWarnedDamage(0.5)).toThrow('no warning');
    });

    it('never kills a typical player from full health, nor on Hard, nor from a rare one', () => {
        const { damageDealt: rare } = eliteBuffs.rare;
        const hard = difficulties.hard.full.damage;
        expect(MOST_TOGETHER).toBeLessThan(TYPICAL_HEALTH);
        expect(MOST_AT_ONCE.ofBoss * hard).toBeLessThan(TYPICAL_HEALTH);
        expect(MOST_AT_ONCE.usual * rare * hard).toBeLessThan(TYPICAL_HEALTH);
        expect(IN_PASSING).toBeLessThan(1);
    });
});

describe('the first rifts', () => {
    const smash = async (level: number) => {
        const { goingEasy } = rift.getCrowdBuffs(1, level);
        const buffs = { goingEasy };
        const [blow, claw] = [
            await tryAttack(content, 'brute', 'smash', buffs),
            await tryAttack(content, 'grunt', 'claw', buffs),
        ];
        return { blow, claw };
    };

    it('go easy on whoever stands in a warning, less so each time, and in full from the fourth', async () => {
        const all = await Promise.all([1, 2, 3, 4, 10].map(smash));
        const shares = all.map(({ blow }) => blow.dealt / (all.at(-1)?.blow.dealt ?? 0));
        expect(shares[0]).toBeCloseTo(0.45, 5);
        expect(shares[1]).toBeGreaterThan(0.5);
        expect(shares[2]).toBeGreaterThan(shares[1] ?? 1);
        expect(shares[2]).toBeLessThan(0.85);
        expect(shares[3]).toBe(1);
        // Neither what comes without a warning changes, nor how often anyone attacks.
        expect(new Set(all.map(({ claw }) => claw.dealt)).size).toBe(1);
        expect(new Set(all.map(({ blow }) => blow.price)).size).toBe(1);
    });

    it('still do once whoever attacked is dead', () => {
        const dead = { user: { health: 0 } } as Parameters<typeof getLostPower>[0];
        const stacks = { goingEasy: countGoingEasy(1) };
        expect(getLostPower({ ...dead, stacks }, { isWarned: true })).toBeCloseTo(0.45, 5);
        expect(getLostPower({ ...dead, stacks })).toBe(1);
        expect(getLostPower({ ...dead, stacks: {} }, { isWarned: true })).toBe(1);
    });
});
