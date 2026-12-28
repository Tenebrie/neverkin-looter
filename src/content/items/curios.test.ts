import { describe, expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { Actor, Content } from '../../sim/api.ts';
import { giveBuff } from '../../sim/buffs.ts';
import type { SimEvent } from '../../sim/events.ts';
import { fitsSlot, getItemDef } from '../../sim/items.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { SkillSlot } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { cervitaurBody } from '../bodies/cervitaurBody.ts';
import { warden } from '../classes/warden.ts';
import { content as gameContent } from '../gameContent.ts';

// Each curio, set off once in a small fight. Briar wears it, and thrusts or leaps to the east.

interface Options {
    content?: Content;
    kind?: string;
    ticks?: number;
    /** Buffs that Briar has from the start. */
    has?: Record<string, number>;
}
type Foe = {
    at: [number, number];
    buffs?: Record<string, number>;
    /** What a status still takes from them. */
    harm?: Record<string, number>;
    health?: number;
};

async function fight(
    curio: string,
    foes: Foe[],
    slot: SkillSlot,
    { content = gameContent, kind = 'grunt', ticks = 40, has = {} }: Options = {},
) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, 'warden', { x: 0, y: 0 });
    const def = getItemDef(content, curio);
    const slotName = cervitaurBody.slots.find((slot) => fitsSlot(def, slot))!.name;
    for (const [buff, stacks] of Object.entries(has))
        giveBuff(content, player, buff, player.id, { stacks });
    const { inventory } = player;
    player.inventory = {
        ...inventory!,
        worn: { ...inventory!.worn, [slotName]: { id: world.nextId++, kind: curio } },
    };
    const enemies = foes.map(({ at: [x, y], buffs = {}, harm = {}, health = 1000 }) => {
        const enemy = spawnActor(world, content, kind, { x, y });
        enemy.health = health;
        for (const [buff, stacks] of Object.entries(buffs))
            giveBuff(content, enemy, buff, player.id, { stacks });
        for (const [buff, amount] of Object.entries(harm))
            giveBuff(content, enemy, buff, player.id, { harm: amount });
        return enemy;
    });
    const still = { move: { x: 0, y: 0 }, aim: { x: 100, y: 0 } };
    const events = await simulation.step(new Map([[player.id, { ...still, skill: slot }]]));
    for (let tick = 0; tick < ticks; tick++)
        events.push(...(await simulation.step(new Map([[player.id, still]]))));
    return { player, enemies, events };
}

const thrust = warden.skills.indexOf('aerialSlam');
const stacksOf = (actor: Actor, buff: string) => actor.buffs[buff]?.stacks ?? 0;
const deathsIn = (events: SimEvent[]) => events.filter(({ type }) => type === 'death');
/** Off to the side, out of reach of the thrust but near whoever it hits. */
const BESIDE: [number, number] = [1.2, 1.6];

describe('Shatterglass Gauntlets', () => {
    it('shatter the frozen, which hurts and chills whoever is near', async () => {
        const frozen = await fight(
            'shatterglassGauntlets',
            [{ at: [1.2, 0], buffs: { frozen: 1 } }, { at: BESIDE }],
            thrust,
            { ticks: 30 },
        );
        const plain = await fight(
            'shatterglassGauntlets',
            [{ at: [1.2, 0] }, { at: BESIDE }],
            thrust,
            {
                ticks: 30,
            },
        );
        // Rather than whether it is still frozen, as the shards may freeze it again.
        const countShatters = ({ events }: typeof frozen) =>
            events.filter((event) => event.type === 'explosion' && event.vfx === 'shatter').length;
        expect(countShatters(frozen)).toBe(1);
        expect(countShatters(plain)).toBe(0);
        expect(frozen.enemies[1]!.health).toBeLessThan(plain.enemies[1]!.health);
        expect(stacksOf(frozen.enemies[1]!, 'chilled')).toBeGreaterThan(0);
    });

    it('let a frozen enemy that the shards finish off die only once', async () => {
        const options = { ticks: 30 };
        const plain = await fight('shatterglassGauntlets', [{ at: [1.2, 0] }], thrust, options);
        const thrustTook = 1000 - plain.enemies[0]!.health;
        expect(thrustTook).toBeGreaterThan(0);
        // Lives through the thrust, but not through the shards.
        const { enemies, events } = await fight(
            'shatterglassGauntlets',
            [{ at: [1.2, 0], buffs: { frozen: 1 }, health: thrustTook + 2 }],
            thrust,
            options,
        );
        expect(enemies[0]!.health).toBe(0);
        expect(deathsIn(events)).toHaveLength(1);
    });
});

describe('Kindling Pouch', () => {
    it('sets whoever is near on fire when someone dies burning', async () => {
        const { enemies } = await fight(
            'kindlingPouch',
            [{ at: [1.2, 0], harm: { burning: 30 }, health: 1 }, { at: BESIDE }],
            thrust,
            { ticks: 20 },
        );
        expect(enemies[0]!.health).toBe(0);
        expect(stacksOf(enemies[1]!, 'heat')).toBeGreaterThan(0);
    });
});

describe('Static Sneakers', () => {
    it('leave static buildup on whoever a leap passes', async () => {
        const { enemies } = await fight('staticSneakers', [{ at: [2.5, 0] }], 'dodge', {
            ticks: 30,
        });
        // As much as a plain static hit, which is a base of 14 and more by attack damage.
        expect(stacksOf(enemies[0]!, 'staticBuildUp')).toBeGreaterThanOrEqual(14);
        expect(stacksOf(enemies[0]!, 'staticBuildUp')).toBeLessThan(30);
    });

    it('make lightning strike whoever is shocked and nearly full', async () => {
        const { enemies, events } = await fight(
            'staticSneakers',
            [{ at: [2.5, 0], buffs: { shocked: 1, staticBuildUp: 99 } }],
            'dodge',
            { ticks: 30 },
        );
        expect(stacksOf(enemies[0]!, 'staticBuildUp')).toBeLessThan(99);
        const strikes = events.filter((event) => event.type === 'hit' && event.cause === 'strike');
        expect(strikes).toContainEqual(expect.objectContaining({ target: enemies[0]!.id }));
    });
});

describe('Bloodletter Cleaver', () => {
    const certain: Content = {
        ...gameContent,
        classes: {
            ...gameContent.classes,
            warden: { ...warden, stats: { ...warden.stats, criticalChance: 1 } },
        },
    };

    it('lets critical hits on the bleeding deal their bleeding at once', async () => {
        const options = { content: certain, ticks: 20 };
        const bleeding = await fight(
            'bloodletterCleaver',
            [{ at: [1.2, 0], harm: { wounded: 60 } }],
            thrust,
            options,
        );
        const plain = await fight('bloodletterCleaver', [{ at: [1.2, 0] }], thrust, options);
        // A part of it would have bled anyway in that time, but far from all of it.
        expect(plain.enemies[0]!.health - bleeding.enemies[0]!.health).toBeGreaterThan(10);
    });

    it('lets a critical hit on someone who wasn’t bleeding only cut them', async () => {
        const { enemies, events } = await fight('bloodletterCleaver', [{ at: [1.2, 0] }], thrust, {
            content: certain,
            // It never hits back, so no thorns hit it again.
            kind: 'mender',
            ticks: 20,
        });
        expect(events.some((event) => event.type === 'hit' && event.cause === 'item')).toBe(false);
        expect(stacksOf(enemies[0]!, 'cuts')).toBeGreaterThan(0);
    });

    it('leaves no more bleeding than a plain hit would, once it tore the wounds open', async () => {
        const options = { content: certain, ticks: 20 };
        const torn = await fight(
            'bloodletterCleaver',
            [{ at: [1.2, 0], harm: { wounded: 60 } }],
            thrust,
            options,
        );
        const plain = await fight('bloodletterCleaver', [{ at: [1.2, 0] }], thrust, options);
        expect(stacksOf(torn.enemies[0]!, 'wounded')).toBe(stacksOf(plain.enemies[0]!, 'wounded'));
    });
});

describe('Thermos', () => {
    it('cracks those who burn and are chilled at once, and blasts whoever is near', async () => {
        const both = { buffs: { chilled: 40 }, harm: { burning: 20 } };
        const cracked = await fight(
            'thermos',
            [{ at: [1.2, 0], ...both }, { at: BESIDE }],
            thrust,
            {
                ticks: 20,
            },
        );
        const plain = await fight('thermos', [{ at: [1.2, 0] }, { at: BESIDE }], thrust, {
            ticks: 20,
        });
        expect(stacksOf(cracked.enemies[0]!, 'burning')).toBe(0);
        expect(cracked.enemies[1]!.health).toBeLessThan(plain.enemies[1]!.health);
    });
});

describe('Capacitor Vest', () => {
    it('stores what resistances take, and discharges it when full', async () => {
        // Rimelings deal cold, which the vest resists.
        const { player, enemies } = await fight('capacitorVest', [{ at: [1, 0] }], 'dodge', {
            kind: 'rimeling',
            ticks: 200,
            has: { capacitor: 95 },
        });
        expect(enemies[0]!.health).toBeLessThan(1000);
        expect(stacksOf(player, 'capacitor')).toBeLessThan(100);
    });
});

describe('Spore Crown', () => {
    it('spreads the poison of those who die of it', async () => {
        const { enemies } = await fight(
            'sporeCrown',
            [{ at: [1.2, 0], buffs: { poisoned: 2000 }, health: 1 }, { at: BESIDE }],
            thrust,
            { ticks: 20 },
        );
        expect(enemies[0]!.health).toBe(0);
        expect(stacksOf(enemies[1]!, 'poisoned')).toBeGreaterThan(500);
    });
});

describe('Copper Antenna', () => {
    const strike = async (heat: number) => {
        const { enemies } = await fight(
            'copperAntenna',
            [{ at: [1.2, 0], buffs: { shocked: 1, staticBuildUp: 99, heat } }, { at: BESIDE }],
            thrust,
            { ticks: 20 },
        );
        expect(stacksOf(enemies[0]!, 'staticBuildUp')).toBe(0);
        return enemies;
    };

    it('leaves as much heat as three hits on whoever lightning strikes or jumps to', async () => {
        const [struck, beside] = await strike(1);
        // The one that was hit has some heat from the hit itself as well.
        expect(stacksOf(struck!, 'heat')).toBeGreaterThanOrEqual(45);
        expect(stacksOf(struck!, 'heat')).toBeLessThan(60);
        expect(stacksOf(beside!, 'heat')).toBe(45);
        expect(stacksOf(struck!, 'burning')).toBe(0);
    });

    it('sets them on fire with the third strike', async () => {
        const [struck] = await strike(2 * 45);
        expect(stacksOf(struck!, 'burning')).toBeGreaterThan(0);
    });
});
