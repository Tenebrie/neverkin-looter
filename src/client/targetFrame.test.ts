import { expect, it } from 'vitest';
import type { ActorDef, Content, SkillDef } from '../sim/content.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import type { ScreenRect } from './render/renderer.ts';
import {
    describeArmor,
    describeResistance,
    findPointedAt,
    getDealtTypes,
    getPickArea,
    isHealable,
    isPickable,
} from './targetFrame.ts';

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

it('says how heavy armor is in words, by the third that it fills', () => {
    expect(describeArmor(1).text).toBe('Lightly Armored');
    expect(describeArmor(5).text).toBe('Armored');
    expect(describeArmor(10)).toEqual({ text: 'Heavily Armored', part: 10 / 15 });
    expect(describeArmor(40)).toEqual({ text: 'Heavily Armored', part: 1 });
});

it('gives a resistance as a number, and says what a weakness does', () => {
    expect(describeResistance(60)).toBe('[[Resistance]] 60%');
    expect(describeResistance(-30)).toBe('[[Resistance]] \u221230%: takes 30% more of it');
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

it('takes the pick area from where the body was drawn, with slack, and the old rectangle without it', () => {
    const world = createWorld(1);
    const game: Content = {
        ...content,
        actors: { ...content.actors, hero: { ...monster, team: 'players' } },
    };
    const hero = spawnActor(world, game, 'hero', { x: 0, y: 0 });
    const near = spawnActor(world, game, 'clawer', { x: 2, y: 3 });
    const far = spawnActor(world, game, 'clawer', { x: 4, y: 3 });
    const toScreen = ({ x, y }: { x: number; y: number }, height: number) => ({
        x: x * 100,
        y: y * 100 - height * 50,
    });
    // Drawn larger than its radius and height say: the first with its arms out, the second taller.
    const drawn: Record<number, ScreenRect> = {
        [near.id]: { left: 140, top: 200, right: 260, bottom: 300 },
        [far.id]: { left: 250, top: 150, right: 330, bottom: 300 },
    };
    const getBounds = (id: number) => drawn[id];
    expect(getPickArea(game, near, toScreen, getBounds)).toEqual({
        left: 130,
        top: 190,
        right: 270,
        bottom: 310,
        middle: { x: 200, y: 250 },
    });
    // Without bounds, as before.
    expect(getPickArea(game, near, toScreen, () => undefined)).toEqual(
        getPickArea(game, near, toScreen),
    );

    const actors = [hero, near, far];
    const at = (x: number, y: number) =>
        findPointedAt(game, hero, actors, { x, y }, toScreen, getBounds)?.id;
    // The arm and the slack around it, which the old rectangle left out.
    expect(at(135, 250)).toBe(near.id);
    expect(at(128, 250)).toBeUndefined();
    // On both, the one whose middle is closer.
    expect(at(255, 260)).toBe(far.id);
    expect(at(245, 250)).toBe(near.id);
    expect(at(290, 160)).toBe(far.id);
});

it('lets the pointer pick allies only for someone who heals, and never themselves or the dead', () => {
    const hero: ActorDef = { ...monster, team: 'players' };
    const game: Content = {
        ...content,
        actors: { ...content.actors, hero, medic: { ...hero, types: { cold: 0.99, life: 0.01 } } },
    };
    const world = createWorld(1);
    const add = (kind: string) => spawnActor(world, game, kind, { x: 0, y: 0 });
    const [plain, medic, dead, clawer] = [add('hero'), add('medic'), add('hero'), add('clawer')];
    dead.health = 0;
    const pickedBy = (player: typeof plain) =>
        [plain, medic, dead, clawer].filter((actor) => isHealable(game, player, actor));
    expect(pickedBy(medic)).toEqual([plain]);
    expect(pickedBy(plain)).toEqual([]);
});
