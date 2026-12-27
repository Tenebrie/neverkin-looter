import { describe, expect, it } from 'vitest';
import { getWorth } from '../sim/experience.ts';
import { getFacing } from '../sim/rectangles.ts';
import { createRng } from '../sim/rng.ts';
import { places } from './allPlaces.ts';
import { content } from './gameContent.ts';
import type { Pack } from './monsterPacks.ts';
import {
    addEasyPack,
    createCrowd,
    createMagicPack,
    createMixedPack,
    createRarePack,
} from './monsterPacks.ts';
import { getCasts, isSwarm } from './riftCasts.ts';
import { rift } from './riftContent.ts';

const seeds = Array.from({ length: 60 }, (_, seed) => seed);
const levels = [1, 2, 3, 4, 5, 8, 10];
const open = (seed: number, level: number, asked = 'wetfield') =>
    rift.generate(createRng(seed), 1, level, { seen: [], asked });

describe('who lives in Wetfield', () => {
    it('is nobody from elsewhere, each from their level on, and at most three kinds at once', () => {
        const from = { browser: 1, doorbuster: 1, vendling: 1, stray: 2, floorModel: 4 };
        for (const level of levels) {
            const seen = new Set<string>();
            for (const seed of seeds) {
                const kinds = new Set(open(seed, level).monsters.map(({ kind }) => kind));
                expect(kinds.size).toBeLessThanOrEqual(3);
                // Somebody at the back, and somebody new wherever there is anyone new.
                expect(kinds).toContain('vendling');
                if (level === 2) expect(kinds).toContain('stray');
                if (level === 4) expect(kinds).toContain('floorModel');
                for (const kind of kinds) seen.add(kind);
            }
            const expected = Object.entries(from).flatMap(([kind, first]) =>
                first <= level ? [kind] : [],
            );
            expect([...seen].sort()).toEqual(expected.sort());
        }
    });

    it('has a stand under every Doorbuster, and none without one', () => {
        for (const seed of seeds.slice(0, 20)) {
            const { monsters, props } = open(seed, 1);
            const placesOf = (all: readonly { kind: string; position: object }[], kind: string) =>
                all.filter((one) => one.kind === kind).map(({ position }) => position);
            expect(placesOf(props, 'figureStand')).toEqual(placesOf(monsters, 'doorbuster'));
        }
    });

    it('is not fuller in the first rifts than later, nor than the harbour by much', () => {
        const count = (level: number, asked?: string) =>
            seeds.reduce((sum, seed) => sum + open(seed, level, asked).monsters.length, 0);
        for (const level of [1, 2, 3])
            expect(count(level) / count(level, 'drownedHarbour')).toBeLessThan(1.25);
        for (const seed of seeds) expect(open(seed, 1).monsters.length).toBeLessThan(150);
    });

    it('has one Stray in a pack at most, of every sort of pack', () => {
        const countStrays = (pack: Pack) => pack.flat().filter(({ kind }) => kind === 'stray');
        for (const level of [2, 4, 7])
            for (const cast of getCasts(places.wetfield.monsters, level)) {
                const isKnown = cast.melee.includes('stray');
                let most = 0;
                for (const seed of seeds) {
                    const rng = createRng(seed);
                    for (const pack of [
                        createCrowd(rng, cast),
                        createMagicPack(rng, cast),
                        createRarePack(rng, cast),
                        addEasyPack(rng, cast, createMixedPack(rng, cast)),
                    ]) {
                        // One swarm is enough.
                        const isCrowd = pack.some((unit) => isSwarm(unit[0]!.kind));
                        expect(pack.length).toBeGreaterThan(isCrowd ? 0 : 1);
                        most = Math.max(most, countStrays(pack).length);
                    }
                }
                expect(most).toBe(Number(isKnown));
            }
    });

    it('is worth as much experience and as many chests as in the harbour', () => {
        const measure = (level: number, asked: string) => {
            let [experience, chests] = [0, 0];
            for (const seed of seeds) {
                const { monsters, entities = [] } = open(seed, level, asked);
                chests += entities.length;
                for (const { buffs = {}, kind, unit } of monsters) {
                    const had = Object.fromEntries(
                        Object.keys(buffs).map((name) => [name, { source: 0, stacks: 1 }]),
                    );
                    if (!content.levels) throw new Error('No levels');
                    experience += getWorth(
                        content,
                        content.levels,
                        { kind, ...(unit && { unit }) },
                        had as never,
                    );
                }
            }
            return { experience, chests };
        };
        let [here, there] = [0, 0];
        for (const level of levels) {
            const [mall, harbour] = [measure(level, 'wetfield'), measure(level, 'drownedHarbour')];
            expect(mall.experience / harbour.experience).toBeGreaterThan(0.85);
            expect(mall.experience / harbour.experience).toBeLessThan(1.15);
            expect(Math.abs(mall.chests / harbour.chests - 1)).toBeLessThan(0.1);
            here += mall.experience;
            there += harbour.experience;
        }
        expect(Math.abs(here / there - 1)).toBeLessThan(0.06);
    });
});

describe('Browsers that sleep', () => {
    it('stand among the mannequins of their room, and look where those look', () => {
        let among = 0;
        let beside = 0;
        for (const seed of seeds) {
            const { monsters, props } = open(seed, 1);
            const figures = props.filter(({ kind }) => kind.startsWith('mannequin'));
            for (const { kind, position, facing } of monsters) {
                if (kind !== 'browser' || facing === undefined) continue;
                among++;
                // Where there is no room beside one, they are only close by.
                expect(figures.some(({ turn = 0 }) => getFacing(turn) === facing)).toBe(true);
                const near = figures.filter(
                    (figure) =>
                        Math.hypot(figure.position.x - position.x, figure.position.y - position.y) <
                        2.7,
                );
                beside += Number(near.length > 0);
                for (const figure of near)
                    expect(
                        Math.hypot(figure.position.x - position.x, figure.position.y - position.y),
                    ).toBeGreaterThan(0.3);
            }
        }
        // In every rift, some do.
        expect(beside / among).toBeGreaterThan(0.95);
        expect(among / seeds.length).toBeGreaterThan(8);
    });
});
