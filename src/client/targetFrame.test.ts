import { expect, it } from 'vitest';
import type { ActorDef, Content, SkillDef } from '../sim/content.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { getDealtTypes } from './targetFrame.ts';

const skill: SkillDef = {
    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 1, arc: 1 },
    values: { damage: 1 },
    execute() {},
};
const monster: ActorDef = {
    team: 'monsters',
    radius: 0.5,
    moveSpeed: 1,
    acceleration: 1,
    maxHealth: 10,
    skills: ['claw'],
};

const content: Content = {
    room: { width: 10, height: 10 },
    actors: {
        clawer: monster,
        burner: { ...monster, types: { fire: 1 } },
        healer: { ...monster, skills: ['shield'] },
    },
    skills: {
        claw: skill,
        storm: { ...skill, damageType: 'static' },
        shield: { ...skill, values: { amount: 5 } },
    },
    buffs: { stormy: { casts: { skill: 'storm', every: 1 } } },
};

it('names what a monster deals, with its own type and what its modifiers cast', () => {
    const world = createWorld(1);
    const add = (kind: string) => spawnActor(world, content, kind, { x: 0, y: 0 });
    expect(getDealtTypes(content, add('clawer'))).toEqual(['physical']);
    const burner = add('burner');
    burner.buffs = { stormy: { stacks: 1, ticksLeft: Infinity, source: 0 } };
    expect(getDealtTypes(content, burner)).toEqual(['fire', 'static']);
    // Shielding friends hurts nobody.
    expect(getDealtTypes(content, add('healer'))).toEqual([]);
});
