import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth } from '../sim/actorStats.ts';
import { getActorDef } from '../sim/content.ts';
import { hasStraightWay } from '../sim/dungeon.ts';
import { isInPen } from '../sim/pens.ts';
import { recordWorld } from '../sim/savedGame.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { places } from './allPlaces.ts';
import { content } from './gameContent.ts';
import { LEADER_MODIFIERS, PACK_MODIFIERS } from './eliteModifiers.ts';

function open(place: string, level = 3, difficulty?: string) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'warden', { x: 0, y: 0 });
    simulation.interventions.train(hero, place, level, difficulty);
    const { rift } = world;
    if (!rift?.training) throw new Error('No place for training');
    const { pens } = rift.training;
    const listPack = (index: number) => world.actors.filter(({ pen }) => pen === index);
    const enter = (index: number) => {
        const pen = pens[index];
        if (pen) hero.position = { ...pen.gate };
    };
    const killPack = (index: number) => {
        for (const one of listPack(index)) simulation.interventions.kill(one, hero);
    };
    const step = async (ticks = 1) => {
        for (let tick = 0; tick < ticks; tick++) await simulation.step(new Map());
    };
    return { world, simulation, hero, rift, pens, listPack, enter, killPack, step };
}

const readModifiers = (pack: readonly Actor[]) =>
    [...new Set(pack.flatMap(({ buffs }) => Object.keys(buffs)))]
        .filter((buff) => [...PACK_MODIFIERS, ...LEADER_MODIFIERS].some((one) => one === buff))
        .sort();

describe.each(Object.entries(places))('the training place of %s', (name, { monsters, boss }) => {
    it('has every monster of it in a pen with its name, and a magic and a rare pack, but no boss', () => {
        const { world, pens, listPack } = open(name);
        for (const { kind } of monsters.flat()) {
            const index = pens.findIndex(({ pack }) => pack === kind);
            expect(pens[index]?.name).toBe(getActorDef(content, { kind }).name);
            expect(listPack(index).some((one) => one.kind === kind)).toBe(true);
        }
        const packOf = (wanted: string) => listPack(pens.findIndex(({ pack }) => pack === wanted));
        expect(packOf('magic').every(({ buffs }) => 'magic' in buffs)).toBe(true);
        expect(packOf('rare').some(({ buffs }) => 'rare' in buffs)).toBe(true);
        expect(world.actors.some(({ kind }) => kind === boss)).toBe(false);
        expect(new Set(pens.map((pen) => pen.name)).size).toBe(pens.length);
    });

    it('has everyone in their own pen, asleep, and a way from the middle through every gate', () => {
        const { rift, pens, listPack } = open(name);
        for (const [index, pen] of pens.entries()) {
            const pack = listPack(index);
            expect(pack.length).toBeGreaterThan(0);
            for (const { position, asleep } of pack) {
                expect(asleep).toBe(true);
                expect(isInPen(pen, position)).toBe(true);
                expect(pens.filter((other) => isInPen(other, position))).toHaveLength(1);
            }
            // From right in front of the gate, into the pen.
            const { at } = pen.area;
            expect(hasStraightWay(rift.dungeon, pen.gate, at, 1)).toBe(true);
            expect(isInPen(pen, rift.dungeon.entrance)).toBe(false);
        }
    });

    it('brings a magic and a rare pack back with other modifiers', async () => {
        const { pens, listPack, enter, killPack, step } = open(name);
        for (const wanted of ['magic', 'rare']) {
            const index = pens.findIndex(({ pack }) => pack === wanted);
            enter(index);
            for (let round = 0; round < 4; round++) {
                const before = readModifiers(listPack(index));
                expect(before.length).toBeGreaterThan(0);
                const isBack = () => listPack(index).every((one) => one.asleep && !one.summoned);
                do {
                    killPack(index);
                    await step();
                    // Again for those who split.
                } while (!isBack());
                expect(readModifiers(listPack(index))).not.toEqual(before);
            }
        }
    });
});

describe('training', () => {
    it('is as hard as a rift of that level and difficulty', () => {
        const healthAt = (level: number, difficulty?: string) => {
            const [one] = open('drownedHarbour', level, difficulty).listPack(0);
            return one ? getMaxHealth(content, one) : 0;
        };
        expect(healthAt(5)).toBeGreaterThan(healthAt(1));
        expect(healthAt(5, 'hard')).toBeGreaterThan(healthAt(5));
    });

    it('gives nothing and saves nothing, however many die', async () => {
        const { world, hero, pens, enter, killPack, step } = open('drownedHarbour', 10);
        const [experience, inventory, queue] = [hero.experience, hero.inventory, hero.lootQueue];
        const saved = JSON.stringify(recordWorld(content, world));
        for (let round = 0; round < 3; round++)
            for (const index of pens.keys()) {
                enter(index);
                killPack(index);
                await step();
            }
        expect(world.drops).toEqual([]);
        expect(hero.experience).toBe(experience);
        expect(hero.inventory).toEqual(inventory);
        expect(hero.lootQueue).toEqual(queue);
        expect(JSON.stringify(recordWorld(content, world))).toBe(saved);
        for (const key of [
            'discovered',
            'riftPlaces',
            'riftsClosed',
            'completedRiftLevel',
        ] as const)
            expect(world[key]).toBeUndefined();
    });
});
