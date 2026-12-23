import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getKeyword, getKeywords } from '../client/keywords.ts';
import type { BuffDef } from '../sim/api.ts';
import { giveBuff } from '../sim/buffs.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, ActorInput, SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { conditions } from './conditions.ts';
import { content } from './gameContent.ts';

/** Two Briars with every skill open, one behind the other, and someone sturdy in front of both. */
function arena() {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const add = (x: number) => {
        const briar = spawnActor(world, content, 'sentinel', { x, y: 0 });
        briar.experience = getExperienceAt(content.levels, 5);
        briar.health = 1e6;
        return briar;
    };
    const [one, other] = [add(0), add(-1.1)];
    const grunt = spawnActor(world, content, 'grunt', { x: 2, y: 0 });
    grunt.health = 1e6;
    const input = (skill?: SkillSlot): ActorInput => ({
        move: { x: 0, y: 0 },
        aim: { ...grunt.position },
        ...(skill !== undefined && { skill }),
    });
    const step = (user?: Actor, skill?: SkillSlot) =>
        simulation.step(
            new Map([one, other].map(({ id }) => [id, input(id === user?.id ? skill : undefined)])),
        );
    /** Uses it, and waits until the enemy has the condition. */
    const use = async (user: Actor, name: 'hindKick' | 'pinningSpear', until: string) => {
        const { skills, secondary } = content.classes.sentinel;
        await step(user, name === secondary ? 'secondary' : skills.indexOf(name));
        for (let tick = 0; tick < 60 && !(until in grunt.buffs); tick++) await step();
        expect(grunt.buffs).toHaveProperty(until);
    };
    return { one, other, grunt, use };
}

it('explain themselves as keywords, with how long they last', () => {
    const keywords = getKeywords(content);
    for (const def of Object.values<BuffDef>(conditions)) {
        const { description } = getKeyword(keywords, def.name ?? '') ?? {};
        expect(description).toBe(def.description);
        // Those without a time of their own last as long as what causes them.
        if (def.seconds !== undefined) expect(description).toContain(`Lasts ${def.seconds} s.`);
    }
});

it('are the same whoever caused them: one pins, and the other kicks loose and into the air', async () => {
    const { one, other, grunt, use } = arena();
    await use(one, 'pinningSpear', 'pinned');
    await use(other, 'hindKick', 'airborne');
    expect(grunt.buffs).not.toHaveProperty('pinned');
});

it('are the same whoever caused them: one immobilizes, and the other kicks loose and into the air', async () => {
    const { one, other, grunt, use } = arena();
    giveBuff(content, grunt, 'immobilized', one.id);
    await use(other, 'hindKick', 'airborne');
    expect(grunt.buffs).not.toHaveProperty('immobilized');
});

it('are the same whoever caused them: one kicks into the air, and the other immobilizes', async () => {
    const { one, other, grunt, use } = arena();
    await use(one, 'hindKick', 'airborne');
    await use(other, 'pinningSpear', 'immobilized');
    expect(grunt.buffs).not.toHaveProperty('airborne');
    expect(grunt.buffs).not.toHaveProperty('pinned');
});

it('hurt more to be kicked loose from, whatever holds', async () => {
    const lose = async (buff?: string) => {
        const { one, other, grunt, use } = arena();
        if (buff !== undefined) giveBuff(content, grunt, buff, one.id);
        await use(other, 'hindKick', 'airborne');
        return 1e6 - grunt.health;
    };
    const free = await lose();
    expect(await lose('pinned')).toBeGreaterThan(free * 1.5);
    expect(await lose('immobilized')).toBeGreaterThan(free * 1.5);
});
