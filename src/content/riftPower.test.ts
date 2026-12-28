import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getAttackPrice } from '../sim/auction.ts';
import { getDamageDealt, getMaxHealth } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { getPowerFactor } from '../sim/powerCurve.ts';
import { createRng } from '../sim/rng.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Traits } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { giveBuff } from '../sim/buffs.ts';
import { content } from './gameContent.ts';
import { rift } from './riftContent.ts';
import { describeRiftPower } from './riftPower.ts';

const still = { x: 0, y: 0 };
/** Ten levels up, where everything is doubled. */
const doubled = { riftborn: 10 };

describe('the power of a rift', () => {
    it('is on everyone who lives there, one stack for each level above the first', () => {
        for (const [level, stacks] of [
            [1, 0],
            [3, 2],
        ] as const) {
            const { monsters, boss } = rift.generate(createRng(1), 1, level);
            if (!boss) throw new Error('No boss');
            for (const { buffs } of [...monsters, boss]) expect(buffs?.riftborn).toBe(stacks);
        }
    });

    it('doubles health and damage every ten levels, whatever else a monster has', () => {
        const world = createWorld(1);
        for (const buffs of [{}, { rare: 1, crowded: 2 }]) {
            const plain = spawnActor(world, content, 'brute', still, { buffs });
            const strong = spawnActor(world, content, 'brute', still, {
                buffs: { ...buffs, ...doubled },
            });
            expect(strong.health).toBeCloseTo(plain.health * 2);
            expect(getMaxHealth(content, strong)).toBe(strong.health);
            const [base, dealt] = [plain, strong].map((one) => getDamageDealt(content, one));
            expect(dealt).toBeCloseTo((base ?? 0) * 2);
        }
    });

    it.each([
        {
            difficulty: 'normal',
            expected: [
                [1, 1, 1],
                [5, 1.2985, 1],
                [10, 1.8, 1],
                [15, 1.8, 1],
            ],
        },
        {
            difficulty: 'hard',
            expected: [
                [1, 1, 1],
                [5, 1.6295, 1.1613],
                [10, 3, 1.4],
                [15, 3, 1.4],
            ],
        },
    ] as const)(
        'is more on $difficulty, which builds up to level 10',
        ({ difficulty, expected }) => {
            const world = createWorld(1);
            const plain = spawnActor(world, content, 'brute', still);
            for (const [level, health, damage] of expected) {
                const curve = getPowerFactor(level);
                const buffs = rift.getCrowdBuffs(1, level, difficulty);
                const strong = spawnActor(world, content, 'brute', still, { buffs });
                expect(strong.health / plain.health / curve, `level ${level}`).toBeCloseTo(
                    health,
                    3,
                );
                expect(getDamageDealt(content, strong) / curve, `level ${level}`).toBeCloseTo(
                    damage,
                    3,
                );
            }
        },
    );

    it('is on the boss too on any difficulty, which is the usual one unless it says so', () => {
        const generate = (difficulty?: string) => {
            const plan = rift.generate(createRng(1), 1, 10, { seen: [] }, difficulty);
            if (!plan.boss) throw new Error('No boss');
            return [...plan.monsters, plan.boss];
        };
        for (const { buffs } of generate('hard')) {
            expect(buffs).toMatchObject({ riftborn: 9, hardRift: 9 });
            expect(buffs).not.toHaveProperty('normalRift');
        }
        for (const { buffs } of generate()) expect(buffs?.normalRift).toBe(9);
        // Only how strong they are is different.
        const whoIsIn = (all: ReturnType<typeof generate>) =>
            all.map(({ kind, position }) => ({ kind, position }));
        expect(whoIsIn(generate('hard'))).toEqual(whoIsIn(generate('normal')));
    });

    it('leaves monsters of level 1 as they are, on any difficulty', () => {
        const world = createWorld(1);
        const plain = spawnActor(world, content, 'brute', still);
        for (const difficulty of Object.keys(rift.difficulties)) {
            const buffs = rift.getCrowdBuffs(1, 1, difficulty);
            const one = spawnActor(world, content, 'brute', still, { buffs });
            expect(one.health).toBe(plain.health);
            expect(getDamageDealt(content, one)).toBe(getDamageDealt(content, plain));
        }
    });

    it('makes no attack cost more of the allowance, so that they still come as often', () => {
        const world = createWorld(1);
        const prices = ([undefined, 'normal', 'hard'] as const).map((difficulty) => {
            const buffs = difficulty && rift.getCrowdBuffs(1, 10, difficulty);
            const one = spawnActor(world, content, 'brute', still, { ...(buffs && { buffs }) });
            return getAttackPrice(content, content.auction, one, 'claw');
        });
        expect(prices[0]).toBeGreaterThan(0);
        for (const price of prices) expect(price).toBeCloseTo(prices[0] ?? 0, 10);
    });

    it('is described with what it does', () => {
        expect(describeRiftPower(1)).not.toMatch(/\d/);
        expect(describeRiftPower(3)).toMatch(/new.*31% health.*15% damage/);
        expect(describeRiftPower(10)).toMatch(/236% health.*87% damage/);
        expect(describeRiftPower(10, 'hard')).toMatch(/460% health.*161% damage/);
        // Nobody new lives there yet.
        expect(describeRiftPower(rift.levels.highest)).not.toContain('new');
    });
});

describe('what reaches a player', () => {
    /** Someone who only stands there, hit by whatever a monster with these buffs does. */
    async function suffer(
        kind: string,
        traits: Traits,
        { dies = false, seconds = 3 }: { dies?: boolean; seconds?: number } = {},
    ) {
        const played: Content = {
            ...content,
            room: { width: 40, height: 40 },
            actors: {
                ...content.actors,
                player: { ...content.actors.player, maxHealth: 1e5 },
            },
        };
        const world = createWorld(1);
        const simulation = createSimulation(played, world, strictHost);
        const player = spawnActor(world, played, 'player', still);
        const monster = spawnActor(world, played, kind, { x: 1.2, y: 0 }, traits);
        if (dies) {
            monster.health = 1;
            // Its own wounds finish it, so nobody has to strike.
            monster.buffs = {
                ...monster.buffs,
                withered: { stacks: 1, ticksLeft: 600, source: player.id },
            };
        }
        let [hits, most] = [0, 0];
        let buildUp = 0;
        for (let i = 0; i < seconds * 60; i++) {
            for (const event of await simulation.step(new Map([[player.id, []]]))) {
                if (event.type !== 'hit' || event.target !== player.id) continue;
                hits++;
                most = Math.max(most, event.amount);
            }
            buildUp = Math.max(buildUp, player.buffs.heat?.gathered?.['harm'] ?? 0);
        }
        return { hits, most, buildUp };
    }

    it.each(['brute', 'rimeling', 'emberSpitter'])('from a %s is doubled once', async (kind) => {
        const [plain, strong] = [await suffer(kind, {}), await suffer(kind, { buffs: doubled })];
        expect(plain.hits).toBeGreaterThan(0);
        expect(strong.most).toBeCloseTo(plain.most * 2, 5);
    });

    it('of a status grows with the hit that leaves it', async () => {
        const options = { seconds: 2 };
        const plain = await suffer('emberSpitter', {}, options);
        const strong = await suffer('emberSpitter', { buffs: doubled }, options);
        expect(plain.buildUp).toBeGreaterThan(0);
        expect(strong.buildUp / plain.buildUp).toBeCloseTo(2, 0);
    });

    it('still counts it once the monster is dead', async () => {
        const [plain, strong] = await Promise.all(
            [{ volatile: 1 }, { volatile: 1, ...doubled }].map((buffs) =>
                suffer('runt', { buffs }, { dies: true }),
            ),
        );
        expect(plain?.most).toBeGreaterThan(0);
        expect(strong?.most).toBeCloseTo((plain?.most ?? 0) * 2, 5);
    });

    it('still counts the difficulty then', async () => {
        const [plain, hard] = await Promise.all(
            [{ volatile: 1 }, { volatile: 1, hardRift: 9 }].map((buffs) =>
                suffer('runt', { buffs }, { dies: true }),
            ),
        );
        expect(plain?.most).toBeGreaterThan(0);
        expect(hard?.most).toBeCloseTo((plain?.most ?? 0) * 1.4, 5);
    });

    it('is on those that a monster splits into', async () => {
        const world = createWorld(1);
        const simulation = createSimulation(
            { ...content, room: { width: 40, height: 40 } },
            world,
            strictHost,
        );
        const monster = spawnActor(world, content, 'brute', still, {
            buffs: { splitting: 1, riftborn: 2, hardRift: 2 },
        });
        monster.health = 0.001;
        giveBuff(content, monster, 'burning', monster.id, { harm: 50 });
        for (let i = 0; i < 60; i++) await simulation.step(new Map());
        expect(world.actors.length).toBeGreaterThan(1);
        for (const { buffs } of world.actors)
            expect([buffs.riftborn?.stacks, buffs.hardRift?.stacks]).toEqual([2, 2]);
    });
});
