import { expect, it } from 'vitest';
import type { ActorDef, Content, SkillDef } from '../sim/content.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { findPointedAt, getDealtTypes, getPickArea, isPickable } from './targetFrame.ts';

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

it('points at a monster within its pick area, the one the overlay draws, and not at friends or the dead', () => {
    const world = createWorld(1);
    const game: Content = {
        ...content,
        actors: { ...content.actors, hero: { ...monster, team: 'players' } },
    };
    const hero = spawnActor(world, game, 'hero', { x: 0, y: 0 });
    const clawer = spawnActor(world, game, 'clawer', { x: 2, y: 3 });
    const dead = spawnActor(world, game, 'clawer', { x: 2, y: 3 });
    dead.health = 0;
    // A hundred pixels to a unit on the ground, and fifty upwards.
    const toScreen = ({ x, y }: { x: number; y: number }, height: number) => ({
        x: x * 100,
        y: y * 100 - height * 50,
    });
    // Fifty pixels tall, half as wide each way as its radius is to its height, and ten more around.
    const area = getPickArea(game, clawer, toScreen);
    expect(area).toEqual({
        left: 165,
        top: 240,
        right: 235,
        bottom: 310,
        middle: { x: 200, y: 275 },
    });
    const actors = [hero, clawer, dead];
    const at = (x: number, y: number) => findPointedAt(game, hero, actors, { x, y }, toScreen);
    expect(at(area.right, area.bottom)?.id).toBe(clawer.id);
    expect(at(area.left, area.top)?.id).toBe(clawer.id);
    expect(at(area.right + 1, 275)).toBeUndefined();
    expect(at(200, area.top - 1)).toBeUndefined();
    expect([hero, clawer, dead].map((actor) => isPickable(game, hero, actor))).toEqual([
        false,
        true,
        false,
    ]);
});
