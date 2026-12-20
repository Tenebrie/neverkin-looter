import { describe, expect, it } from 'vitest';
import { getDamageDealt, getMaxHealth } from '../sim/actorStats.ts';
import { isOpen } from '../sim/dungeon.ts';
import { createRng } from '../sim/rng.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { eliteBuffs } from './eliteModifiers.ts';
import { content } from './gameContent.ts';
import { rift } from './riftContent.ts';

const seeds = Array.from({ length: 40 }, (_, seed) => seed);

it.each(seeds)('puts everything in a rift on open floor (seed %i)', (seed) => {
    const { dungeon, objects, monsters, boss } = rift.generate(createRng(seed), 1);
    const misplaced = [...objects, ...monsters, boss].filter(
        ({ kind, position }) => kind !== 'pillar' && !isOpen(dungeon, position),
    );
    expect(misplaced).toEqual([]);
    expect(objects.some(({ kind }) => kind === 'wayTorch')).toBe(true);
    // Two for every side room.
    const sideRooms = objects.filter(({ kind }) => kind === 'sideTorch').length / 2;
    expect(sideRooms).toBeGreaterThanOrEqual(3);
    expect(sideRooms).toBeLessThanOrEqual(6);
});

describe('the monsters of a rift', () => {
    const spawnAll = (seed: number, players: number) => {
        const world = createWorld();
        const { monsters, boss } = rift.generate(createRng(seed), players);
        return [...monsters, boss].map((one) =>
            spawnActor(world, content, one.kind, one.position, one),
        );
    };

    it.each(seeds)('always include a few special ones (seed %i)', (seed) => {
        const everyone = spawnAll(seed, 1);
        const rares = everyone.filter(({ buffs }) => 'rare' in buffs);
        expect(rares).toHaveLength(3);
        for (const { buffs, label } of rares) {
            expect(label).toBeTruthy();
            expect(Object.keys(buffs).length).toBeGreaterThanOrEqual(3);
        }
        expect(everyone.filter(({ buffs }) => 'magic' in buffs).length).toBeGreaterThanOrEqual(6);
        expect(everyone.length).toBeLessThan(150);
    });

    it('have more health for more players', () => {
        const total = (players: number) =>
            spawnAll(1, players).reduce((sum, { health }) => sum + health, 0);
        expect(total(2)).toBeCloseTo(total(1) * 1.5);
        expect(total(4)).toBeGreaterThan(total(3));
    });

    it('never take more than 40% of a full health bar with one hit', () => {
        const least = Math.min(...content.classes.map((kind) => content.actors[kind].maxHealth));
        const world = createWorld();
        const cast = Object.values(content.buffs).flatMap((def) => {
            const { casts, castsOnDeath } = def as (typeof eliteBuffs)['rare'] & {
                casts?: { skill: string };
            };
            return [casts?.skill ?? [], castsOnDeath ?? []].flat();
        });
        let checked = 0;
        for (const [kind, { team, skills }] of Object.entries(content.actors)) {
            if (team !== 'monsters') continue;
            const { title } = content.actors[kind as 'unhugged'] as { title?: string };
            const buffs = title === undefined ? { rare: 1 } : {};
            const actor = spawnActor(world, content, kind, { x: 0, y: 0 }, { buffs });
            expect(getMaxHealth(content, actor)).toBe(actor.health);
            for (const skill of [...skills, ...cast]) {
                const { values } = content.skills[skill as 'claw'] as {
                    values?: { damage?: number };
                };
                if (values?.damage === undefined) continue;
                checked++;
                expect(values.damage * getDamageDealt(content, actor)).toBeLessThan(least * 0.4);
            }
        }
        expect(checked).toBeGreaterThan(8);
    });
});
