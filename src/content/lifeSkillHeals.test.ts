import { expect, it } from 'vitest';
import { ofPlayers, skills, useSkill } from '../../tests/support/skillBesideAlly.ts';

/** The lash that comes before every skill, alone. It is always the same. */
const lashes = new Map<boolean, ReturnType<typeof useSkill>>();
const useLash = (types: Parameters<typeof useSkill>[1], atAlly: boolean) => {
    const lash = lashes.get(atAlly) ?? useSkill('recall', types, atAlly);
    lashes.set(atAlly, lash);
    return lash;
};

/** How often a skill itself hits and heals, without that lash. */
async function countOwn(skill: string) {
    const types = { cold: 0.5, life: 0.5 };
    const counts = { hits: 0, heals: 0 };
    for (const atAlly of [true, false]) {
        const all = await useSkill(skill, types, atAlly);
        const lash = await useLash(types, atAlly);
        counts.hits += all.hits - lash.hits;
        counts.heals += all.heals - lash.heals;
        expect(all.wasUsed, `${skill} was used`).toBe(true);
    }
    return counts;
}

it.each(ofPlayers.filter((name) => skills[name]?.damageType === undefined))(
    '%s heals an ally if it can hit an enemy next to them',
    async (skill) => {
        const { hits, heals } = await countOwn(skill);
        expect(heals > 0).toBe(hits > 0);
    },
);
