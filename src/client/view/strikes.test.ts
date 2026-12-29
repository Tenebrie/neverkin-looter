import { afterEach, expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { Actor } from '../../sim/world.ts';
import { hitFeel } from '../hitFeel.ts';
import { tuning } from '../tuning.ts';
import { createStrikes } from './strikes.ts';

const body = { radius: 0.5, moveSpeed: 4, acceleration: 1000, maxHealth: 100, skills: [] };
const skill = (cast: string) => ({ windup: 0.1, recovery: 0.4, vfx: { cast }, attack: 'light' });
const content = {
    buffs: {},
    actors: {
        friend: { ...body, team: 'players' },
        rat: { ...body, team: 'monsters' },
        dummy: { ...body, team: 'monsters', neverDies: true },
    },
    skills: { swing: skill('slash'), shoot: skill('shot') },
} as unknown as Content;

const HERO = 1;
const place = (id: number, kind: string, x: number) =>
    ({ id, kind, health: 100, position: { x, y: 0 }, buffs: {} }) as unknown as Actor;
const everyone = [
    place(HERO, 'friend', 0),
    place(2, 'rat', 1),
    place(3, 'rat', 2),
    place(4, 'dummy', 3),
    place(5, 'friend', 1),
];
const actors = new Map(everyone.map((one) => [one.id, one]));

const use = (name: string): SimEvent => ({
    ...{ type: 'skill', actor: HERO, kind: 'friend', skill: name },
    ...{ position: { x: 0, y: 0 }, facing: 0 },
});
const hit = (target: number, amount = 10): SimEvent => ({
    ...{ type: 'hit', source: HERO, target, amount, damageType: 'physical', attack: 'light' },
});
/** Tells what each hit weighs, frame by frame. */
const read = (...frames: SimEvent[][]) => {
    const strikes = createStrikes(content);
    return frames.flatMap((events, at) => [...strikes.read(events, actors, 100 + at * 3).values()]);
};

afterEach(() => tuning.reset());

it('gives all of it to the first that a swing meets, and a part to everyone after that', () => {
    const [first, second, third] = read([use('swing'), hit(3)], [hit(2)], [hit(4)]);
    expect(first).toMatchObject({ target: 3, share: 1, holds: hitFeel.light.holds.value });
    for (const other of [second, third]) {
        expect(other?.share).toBeLessThan(0.5);
        expect(other?.holds).toBeLessThan((first?.holds ?? 0) * 0.5);
    }
});

it('takes the closest of those that it meets at once for the first', () => {
    const shares = read([use('swing'), hit(3), hit(2)]).map(({ target, share }) => [target, share]);
    expect(shares).toContainEqual([2, 1]);
    expect(shares).not.toContainEqual([3, 1]);
});

it('counts two weapons at once as one swing, and the next swing anew', () => {
    const [one, other] = read([use('swing'), use('swing'), hit(2, 5), hit(2, 5)], []);
    expect([one?.share, other?.share]).toEqual([1, 1]);
    const again = read([use('swing'), hit(2)], [use('swing'), hit(3)]);
    expect(again.map(({ share }) => share)).toEqual([1, 1]);
});

it('holds whoever dies of it for longest, also before the server says so', () => {
    const death: SimEvent = { type: 'death', actor: 2, kind: 'rat', position: { x: 1, y: 0 } };
    const [usual] = read([use('swing'), hit(2)]);
    for (const events of [[hit(2), death], [hit(2, 100)], [hit(2, 50), hit(2, 50)]]) {
        const [strike] = read([use('swing'), ...events]);
        expect(strike?.isDeadly).toBe(true);
        expect(strike?.holds).toBeGreaterThan((usual?.holds ?? 0) * 1.5);
    }
    expect(read([use('swing'), hit(4, 500)])[0]?.isDeadly).toBe(false);
});

it('is only about weapons that meet a monster themselves', () => {
    expect(read([use('shoot'), hit(2)])).toEqual([]);
    expect(read([use('swing'), hit(5)])).toEqual([]);
    expect(read([use('swing'), { ...hit(2), cause: 'item' } as SimEvent])).toEqual([]);
});

it('holds nobody without the weight that is on trial', () => {
    tuning.set('hits.weight', 0);
    for (const { holds, drags } of read([use('swing'), hit(2, 100)])) {
        expect(holds).toBe(0);
        expect(drags).toBe(hitFeel.light.drag.value);
    }
});
