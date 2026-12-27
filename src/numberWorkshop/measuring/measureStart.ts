import type { Content } from '../../sim/content.ts';
import type { SkillName } from '../../sim/names.ts';
import { getSkillIn } from '../../sim/skills.ts';
import type { Host } from '../../sim/simulation.ts';
import type { SkillSlot } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { EnemyCount } from '../expectedCurve.ts';
import { averageSources } from '../damageSources.ts';
import type { MeasuredStart } from '../measurements.ts';
import type { FightResult, Routine } from './basicFight.ts';
import { runBasicFight } from './basicFight.ts';
import { getSecondsToDie } from './gearedPlayer.ts';

const FIGHTS = 8;
const SECONDS = 60;

const average = (values: readonly number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

/** A class at level 1 in what it starts with: each of its two basic skills alone, and both in turns. */
export async function measureStart(
    content: Content,
    kind: string,
    host: Host,
): Promise<MeasuredStart> {
    const fight = async (enemies: EnemyCount, routine: Routine): Promise<FightResult> => {
        const all: FightResult[] = [];
        for (let seed = 1; seed <= FIGHTS; seed++)
            all.push(
                await runBasicFight(
                    content,
                    { kind, level: 1, enemies, routine, seconds: SECONDS, seed },
                    host,
                ),
            );
        const mean = (part: Exclude<keyof FightResult, 'sources'>) =>
            average(all.map((one) => one[part]));
        return {
            average: mean('average'),
            bestSecond: mean('bestSecond'),
            bestFive: mean('bestFive'),
            building: mean('building'),
            sources: averageSources(all.map(({ sources }) => sources)),
        };
    };
    const actor = spawnActor(createWorld(1), content, kind, { x: 0, y: 0 });
    const findSkill = (slot: SkillSlot): SkillName => {
        const skill = getSkillIn(content, actor, slot);
        if (skill === undefined) throw new Error(`A ${kind} has nothing in slot ${slot}`);
        return skill;
    };
    const measure = async (enemies: EnemyCount) => {
        const { building, average, bestSecond, bestFive } = await fight(enemies, 'both');
        const both = { average, bestSecond, bestFive };
        const [builder, spender] = [
            await fight(enemies, 'builder'),
            await fight(enemies, 'spender'),
        ];
        return { building, damage: { builder: builder.average, spender: spender.average, both } };
    };
    const [one, five] = [await measure(1), await measure(5)];
    return {
        kind,
        ...{ builder: findSkill(0), spender: findSkill('secondary'), building: one.building },
        damage: { 1: one.damage, 5: five.damage },
        secondsToDie: getSecondsToDie(content, actor, 1),
    };
}
