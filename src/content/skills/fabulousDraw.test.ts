import { describe, expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { giveBuff } from '../../sim/buffs.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { Actor } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';
import { CARDS, HAND_SIZE } from '../tarotCards.ts';
import { fabulousDraw } from './fabulousDraw.ts';

const NEXT = ['nextTower', 'nextDeath', 'nextMoon'];

const countHand = ({ buffs }: Actor) =>
    CARDS.reduce((sum, card) => sum + (buffs[card]?.stacks ?? 0), 0);
const nextOf = ({ buffs }: Actor) => NEXT.filter((name) => name in buffs);

async function setup(enemies: number) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const witch = spawnActor(world, content, 'hexdealer', { x: 0, y: 0 });
    // Already fighting, so that she doesn't draw by herself.
    giveBuff(content, witch, 'fighting', witch.id);
    const dummies = Array.from({ length: enemies }, (_, i) => {
        const dummy = spawnActor(world, content, 'targetDummy', { x: 1.5, y: i - 1 });
        return dummy;
    });
    const events: SimEvent[] = [];
    const run = async (seconds: number, skill?: number) => {
        for (let i = 0; i < Math.round(seconds * 60); i++) {
            const input = { move: { x: 0, y: 0 }, aim: { x: 10, y: 0 } };
            const wanted = skill === undefined ? input : { ...input, skill };
            events.push(...(await simulation.step(new Map([[witch.id, wanted]]))));
        }
    };
    const swing = async () => {
        await run(1 / 60, 0);
        await run(fabulousDraw.windup + fabulousDraw.recovery);
    };
    const setNext = (name: string) => {
        const others = Object.entries(witch.buffs).filter(([buff]) => !NEXT.includes(buff));
        witch.buffs = Object.fromEntries(others);
        giveBuff(content, witch, name, witch.id);
    };
    await run(1 / 60);
    return { witch, dummies, events, run, swing, setNext };
}

describe('the next card', () => {
    it('is kept for as long as she hits nobody', async () => {
        const { witch, swing } = await setup(0);
        const before = nextOf(witch);
        expect(before).toHaveLength(1);
        for (let i = 0; i < 4; i++) await swing();
        expect(nextOf(witch)).toEqual(before);
        expect(countHand(witch)).toBe(0);
    });

    it.each(['Tower', 'Death', 'Moon'])('is drawn once for a hit (%s)', async (name) => {
        const { witch, swing, setNext } = await setup(3);
        setNext(`next${name}`);
        await swing();
        expect(countHand(witch)).toBe(1);
        expect(witch.buffs).toHaveProperty(name.toLowerCase());
        expect(nextOf(witch)).toHaveLength(1);
    });

    it('already works for the swing that draws it', async () => {
        for (const [name, buff] of [
            ['nextDeath', 'withered'],
            ['nextMoon', 'slowed'],
        ] as const) {
            const { dummies, swing, setNext } = await setup(3);
            setNext(name);
            await swing();
            for (const { buffs } of dummies) expect(buffs).toHaveProperty(buff);
        }
        const { events, swing, setNext } = await setup(1);
        setNext('nextTower');
        await swing();
        expect(events.filter(({ type }) => type === 'hit')).toHaveLength(2);
        expect(events.filter(({ type }) => type === 'explosion')).toHaveLength(1);
    });

    it('is gone once her hand is full, and then the swing does nothing extra', async () => {
        const { witch, events, swing } = await setup(1);
        for (let i = 0; i < HAND_SIZE; i++) await swing();
        expect(countHand(witch)).toBe(HAND_SIZE);
        expect(nextOf(witch)).toEqual([]);
        events.length = 0;
        await swing();
        expect(countHand(witch)).toBe(HAND_SIZE);
        expect(events.filter(({ type }) => type === 'hit')).toHaveLength(1);
        expect(events.filter(({ type }) => type === 'explosion')).toHaveLength(0);
    });
});

it('fills her hand only when she is left alone', async () => {
    const { witch, dummies, run } = await setup(0);
    expect(dummies).toEqual([]);
    for (let i = 0; i < 4; i++) {
        giveBuff(content, witch, 'fighting', witch.id);
        await run(3);
    }
    expect(countHand(witch)).toBe(0);
    await run(12);
    expect(countHand(witch)).toBe(HAND_SIZE);
    expect(nextOf(witch)).toEqual([]);
});

it('counts as fighting when she hits someone or is hurt', async () => {
    const hitting = await setup(1);
    await hitting.run(6);
    expect(hitting.witch.buffs).not.toHaveProperty('fighting');
    await hitting.swing();
    expect(hitting.witch.buffs).toHaveProperty('fighting');
});
