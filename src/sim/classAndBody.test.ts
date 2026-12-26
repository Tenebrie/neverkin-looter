import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth, getRadius } from './actorStats.ts';
import type { ClassBodyDef, ClassDef, Content } from './content.ts';
import { getActorDef, getActorDefOfKind } from './content.ts';
import { canEverWear } from './monsterDrops.ts';
import { createSimulation } from './simulation.ts';
import { getSkillChoice } from './skillChoice.ts';
import { isDodge } from './skills.ts';
import { getStats } from './stats.ts';
import { createWorld, spawnActor } from './world.ts';

const slot = (name: string) => ({
    ...{ name, label: name, takes: name, at: { x: 0, y: 0 } },
    size: { width: 2, height: 2 },
});
const createBody = (name: string, size: number, slots: string[]): ClassBodyDef => ({
    ...{ name, radius: size, moveSpeed: size * 10, acceleration: 50, maxHealth: size * 100 },
    ...{ height: size * 4, slots: slots.map(slot), size: { width: 4, height: 4 } },
    models: {
        mage: { female: 'witch', male: 'witchMan' },
        dancer: { female: 'dancer' },
    },
});
const createClass = (bodies: ClassDef['bodies'], spellPower: number): ClassDef => ({
    ...{ team: 'players', skills: [], respawnTime: 1, stats: { spellPower } },
    bodies,
    look: { color: 0xff0000, light: { color: 0x00ff00, intensity: 1, range: 2 } },
});
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        grunt: {
            ...{ team: 'monsters', skills: [], radius: 1, moveSpeed: 1, acceleration: 1 },
            maxHealth: 7,
        },
        novice: {
            ...{ team: 'players', skills: [], radius: 0.3, moveSpeed: 1, acceleration: 1 },
            maxHealth: 9,
        },
    },
    classes: {
        mage: createClass(['small', 'large'], 3),
        dancer: createClass(['large'], 5),
        clown: createClass(['small'], 7),
    },
    bodies: {
        small: createBody('Small', 0.5, ['head']),
        large: createBody('Large', 1, ['head', 'tail']),
    },
    skills: {},
};
const START = { x: 0, y: 0 };

describe('an actor of a class', () => {
    it('has the rules of the class and the numbers of its body', () => {
        const world = createWorld(1);
        const small = spawnActor(world, content, 'mage', START);
        const large = spawnActor(world, content, 'mage', START, { body: 'large' });
        expect([small, large].map(({ body }) => body)).toEqual(['small', 'large']);
        expect([small, large].map((one) => getRadius(content, one))).toEqual([0.5, 1]);
        expect([small, large].map((one) => getMaxHealth(content, one))).toEqual([50, 100]);
        expect([small.health, large.health]).toEqual([50, 100]);
        expect(getActorDef(content, large)).toMatchObject({ moveSpeed: 10, respawnTime: 1 });
        const tail = { name: 'Bow', icon: '', shape: ['#'], wornOn: 'tail' };
        expect([small, large].map((one) => canEverWear(content, one, tail))).toEqual([false, true]);
    });

    it('dodges as its body does, or as its class can, once its player chose that', () => {
        const [roll, leap, vanish] = ['roll', 'leap', 'vanish'];
        const { small, large } = content.bodies ?? {};
        const { mage } = content.classes ?? {};
        if (!small || !large || !mage) throw new Error('No bodies');
        const dodging: Content = {
            ...content,
            bodies: { small: { ...small, dodge: roll }, large: { ...large, dodge: leap } },
            classes: { mage: { ...mage, otherDodges: [vanish] } },
        };
        const kind = 'mage';
        const getDodge = (body: string, chosen?: string) =>
            getSkillChoice(dodging, {
                ...{ kind, body, buffs: {} },
                ...(chosen !== undefined && { chosenSkills: { dodge: chosen } }),
            }).dodge;
        expect(['small', 'large'].map((body) => getDodge(body))).toEqual([roll, leap]);
        expect(['small', 'large'].map((body) => getDodge(body, vanish))).toEqual([vanish, vanish]);
        // What another body can do is none of theirs, and nobody is left without a dodge.
        expect(getDodge('small', leap)).toBe(roll);
        const identity = { kind, body: 'small', buffs: {} };
        const areDodges = [roll, vanish, leap].map((skill) => isDodge(dodging, identity, skill));
        expect(areDodges).toEqual([true, true, false]);
    });

    it('is not taken for another of its class that shares its buffs and items', () => {
        const [buffs, kind] = [{}, 'mage'];
        const spellPowerOf = (its: Content, body: string) =>
            getStats(its, { kind, body, buffs }).spellPower;
        expect(spellPowerOf(content, 'small')).toBe(3);
        const { maxHealth } = getActorDef(content, { kind, body: 'large' });
        expect(maxHealth).toBe(100);
        expect(getMaxHealth(content, { kind, body: 'small', buffs })).toBe(50);
        expect(getMaxHealth(content, { kind, body: 'large', buffs })).toBe(100);
    });

    it('looks like its gender, or like the female of its class without a model for that', () => {
        const modelOf = (kind: string, gender?: 'female' | 'male' | 'nonbinary') =>
            getActorDef(content, { kind, body: 'large', ...(gender && { gender }) }).model;
        expect(modelOf('mage', 'male')).toMatchObject({
            ...{ name: 'witchMan', height: 4, color: 0xff0000 },
            light: { color: 0x00ff00 },
        });
        for (const gender of ['female', 'nonbinary', undefined] as const)
            expect(modelOf('mage', gender)?.name).toBe('witch');
        expect(modelOf('dancer', 'male')?.name).toBe('dancer');
        expect(getActorDefOfKind(content, 'clown').model).toBeUndefined();
    });

    it('keeps one definition for each combination, and so do all others', () => {
        const mage = { kind: 'mage', body: 'large', gender: 'male' } as const;
        expect(getActorDef(content, { ...mage })).toBe(getActorDef(content, mage));
        expect(getActorDef(content, mage)).not.toBe(getActorDefOfKind(content, 'mage'));
        expect(getActorDef(content, { kind: 'grunt' })).toBe(content.actors['grunt']);
    });

    it('fails for a class or a body that the game does not have', () => {
        expect(() => getActorDef(content, { kind: 'nobody' })).toThrow('nobody');
        expect(() => getActorDef(content, { kind: 'mage', body: 'round' })).toThrow('round');
    });
});

describe('someone who changes class', () => {
    const change = (from: string, body: string | undefined, to: string) => {
        const world = createWorld(1);
        const simulation = createSimulation(content, world, strictHost);
        const traits = { body, gender: 'male', name: 'Wren' } as const;
        const actor = spawnActor(world, content, from, START, traits);
        simulation.changeKind(actor.id, to);
        return actor;
    };

    it('keeps the body if the new class can have it, and otherwise gets its usual one', () => {
        expect(change('dancer', 'large', 'mage')).toMatchObject({ kind: 'mage', body: 'large' });
        expect(change('mage', 'large', 'clown')).toMatchObject({ body: 'small', health: 50 });
        expect(change('mage', 'large', 'clown')).toMatchObject({ gender: 'male', name: 'Wren' });
    });

    it('has a body and a gender only where there is a choice', () => {
        const novice = change('mage', 'large', 'novice');
        expect(novice).not.toHaveProperty('body');
        expect(novice.health).toBe(9);
        expect(change('novice', undefined, 'dancer')).toMatchObject({ body: 'large' });
    });
});
