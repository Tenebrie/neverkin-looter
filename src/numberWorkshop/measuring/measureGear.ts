import type { Content } from '../../sim/content.ts';
import { getSkillIn } from '../../sim/skills.ts';
import type { Host } from '../../sim/simulation.ts';
import { DAMAGE_GROUP_NAMES, sumSources } from '../damageSources.ts';
import type { EnemyCount } from '../expectedCurve.ts';
import type { MeasuredType } from '../measurements.ts';
import { runBasicFight } from './basicFight.ts';
import type { GearedLife, Measure } from './gearedLife.ts';
import { average, compareLives, TRIED_LEVEL } from './gearedLife.ts';
import { getSecondsToDie } from './gearedPlayer.ts';
import { listAffixes, tryAffixes } from './measureAffixes.ts';
import { getArms, tryArms } from './measureArms.ts';
import { tryItems } from './measureItems.ts';
import type { LifeSetup } from './measureLife.ts';
import { startLife } from './measureLife.ts';
import type { RiftSurvey } from './riftHaul.ts';

// What gear is worth, in two ways. The first is the same player in the same fight with something and without.
// The second compares those who happen to wear it with those who don't, which also counts whatever else the
// lucky ones have.

const FIGHT_SECONDS = 25;

export interface GearedLifeSetup extends Pick<LifeSetup, 'kind' | 'build' | 'seed'> {
    /** Whether they also try every affix and every base, which takes the longest. */
    tries: boolean;
}

/** Lives up to `TRIED_LEVEL`, and fights there as they are and, if they try things, with each of them. */
export async function measureGearedLife(
    content: Content,
    { kind, build, seed, tries }: GearedLifeSetup,
    surveys: readonly (readonly RiftSurvey[])[],
    host: Host,
): Promise<GearedLife> {
    const life = startLife(content, { kind, build, seed }, surveys);
    for (let level = 1; level < TRIED_LEVEL; level++) {
        life.reach(level);
        life.clearLevel(level);
    }
    life.reach(TRIED_LEVEL);
    const { actor } = life;
    const { inventory } = actor;
    if (!inventory) throw new Error(`A ${kind} wears nothing`);
    const { worn } = inventory;

    const fight = (enemies: EnemyCount, wears: typeof worn) => {
        const setup = { kind, level: TRIED_LEVEL, enemies, routine: 'both', seed } as const;
        return runBasicFight(content, { ...setup, worn: wears, seconds: FIGHT_SECONDS }, host);
    };
    const measure: Measure = async (wears) => {
        actor.inventory = { ...inventory, worn: wears };
        const survival = getSecondsToDie(content, actor, TRIED_LEVEL);
        actor.inventory = inventory;
        const [one, five] = [await fight(1, wears), await fight(5, wears)];
        return { 1: one.average, 5: five.average, survival };
    };
    const [one, five] = [await fight(1, worn), await fight(5, worn)];
    return {
        ...{ kind, build, worn, arms: getArms(content, worn) },
        skills: ([0, 'secondary'] as const).flatMap(
            (slot) => getSkillIn(content, actor, slot) ?? [],
        ),
        secondsToDie: getSecondsToDie(content, actor, TRIED_LEVEL),
        wears: {
            affixes: listAffixes(worn),
            items: [...new Set(Object.values(worn).map((item) => item.kind))],
        },
        damage: { 1: one.average, 5: five.average },
        sources: { 1: one.sources, 5: five.sources },
        gains: tries
            ? {
                  affixes: await tryAffixes(content, kind, worn, measure),
                  ...(await tryItems(content, actor, worn, measure)),
                  arms: await tryArms(content, actor, worn, measure),
              }
            : { affixes: {}, items: {}, places: {}, arms: {} },
    };
}

/** From this share of someone's damage on, a type counts as one that they use. */
const USED = 0.1;

/** How much of what everyone deals is of each type, and how those do who use it. */
export function summariseTypes(lives: readonly GearedLife[]): MeasuredType[] {
    const compared = compareLives(lives);
    return DAMAGE_GROUP_NAMES.flatMap((group) => {
        const shareOf = ({ sources }: GearedLife, enemies: EnemyCount) =>
            // Some only heal, and deal nothing at all.
            sumSources(sources[enemies], group) / (sumSources(sources[enemies]) || 1);
        const mean = (enemies: EnemyCount) => average(lives.map((life) => shareOf(life, enemies)));
        const share = { 1: mean(1), 5: mean(5) };
        if (share[1] + share[5] === 0) return [];
        const worth = compared((life) => shareOf(life, 1) >= USED);
        return [{ group, share, usedBy: worth.share, ...worth.having }];
    });
}
