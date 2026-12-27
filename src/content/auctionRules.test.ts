import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import { getAttackPrice } from '../sim/auction.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { auction, TYPICAL_HEALTH } from './auctionRules.ts';
import { content as game } from './gameContent.ts';

const target: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 },
    ...{ maxHealth: 1e6, skills: [] },
};
const attacks = Object.entries<ActorDef>(game.actors).flatMap(([kind, { team, skills }]) =>
    team === 'monsters' ? skills.map((skill, slot) => ({ kind, skill, slot })) : [],
);

/** What one use of a skill does to someone who stands still, and what it costs. A charge goes on until the bite. */
async function tryOut(kind: string, skill: string, buffs: Record<string, number> = {}) {
    const actors: Record<string, ActorDef> = { ...game.actors };
    const def = actors[kind];
    if (!def) throw new Error(`Unknown monster: ${kind}`);
    // Only what it does matters here, not what its user needs for it.
    const tried = { ...getSkillDef(game, skill) };
    delete tried.canUse;
    const { area, carries, values, windup, recovery } = tried;
    // Those that hurt by themselves are over then.
    const isCharge = carries !== undefined && !('dealsInAll' in tried) && !values?.['damage'];
    const content: Content = {
        ...game,
        actors: { ...actors, target },
        skills: { ...game.skills, [skill]: tried },
    };
    const world = createWorld(1);
    // Only what it costs matters here, not whose turn it is.
    world.auction = 'off';
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'target', { x: 0, y: 0 });
    // Where it attacks from: right in front of someone, or about where those stand who keep away.
    const monster = spawnActor(
        world,
        content,
        kind,
        { x: Math.min(6, area.range), y: 0 },
        { buffs },
    );
    monster.facing = Math.PI;
    const price = getAttackPrice(content, auction, monster, skill);
    const slot = def.skills.indexOf(skill);
    let dealt = 0;
    let isDone = false;
    for (let tick = 0; tick < Math.max(6, windup + recovery + 2) * 60; tick++) {
        const aim = { ...hero.position };
        const isBiting = isCharge && !monster.action && tick > 0 && !isDone;
        const use = tick === 0 ? { skill: slot } : isBiting ? { skill: 0 } : {};
        if (isBiting) isDone = true;
        const still = { move: { x: 0, y: 0 }, aim };
        const inputs = new Map([
            [hero.id, still],
            // Standing still, as those that dance would come closer.
            [monster.id, { ...still, ...use }],
        ]);
        for (const event of await simulation.step(inputs))
            // Whoever it calls for pays for their own attacks.
            if (
                event.type === 'hit' &&
                event.target === hero.id &&
                event.source === monster.id &&
                !event.cause
            )
                dealt += event.amount;
    }
    return { price, dealt, hasMarks: Object.keys(hero.buffs).length > 0 };
}

describe('the price of an attack', () => {
    it.each(attacks)('is what $skill of a $kind really deals', async ({ kind, skill }) => {
        const { price, dealt, hasMarks } = await tryOut(kind, skill);
        expect(price * TYPICAL_HEALTH).toBeCloseTo(dealt, 5);
        // Whatever is free does nothing to players at all.
        if (price === 0) expect(hasMarks).toBe(false);
    });

    it('counts what makes someone special, but not their level, as players grow too', async () => {
        const plain = await tryOut('grunt', 'claw');
        const magic = await tryOut('grunt', 'claw', { magic: 1 });
        const deep = await tryOut('grunt', 'claw', { riftborn: 10 });
        expect(magic.price).toBeGreaterThan(plain.price);
        expect(magic.price * TYPICAL_HEALTH).toBeCloseTo(magic.dealt, 5);
        expect(deep.dealt).toBeCloseTo(plain.dealt * 2, 5);
        expect(deep.price).toBeCloseTo(plain.price, 5);
    });
});
