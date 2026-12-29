import { afterEach, describe, expect, it } from 'vitest';
import type { TimedEvent } from '../../net/snapshot.ts';
import type { Content, SkillDef } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { Tie } from '../../sim/ties.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { tuning } from '../tuning.ts';
import type { FindSweep } from './hitMoments.ts';
import { createHitMoments } from './hitMoments.ts';

const body = { radius: 0.5, moveSpeed: 4, acceleration: 1000, maxHealth: 100 };
const RANGE = 3;
const attack = (cast: 'slash' | 'thrust' | 'slam', area: SkillDef['area']) => ({
    ...{ windup: 0.2, recovery: 0.4, moveFactor: 1, area, vfx: { cast } },
    execute() {},
});
const content = {
    room: { width: 80, height: 80 },
    buffs: { cut: {}, linked: { theme: {}, sharesHits: { within: 15 } } },
    actors: {
        hero: { ...body, team: 'players', skills: ['swing', 'thrust', 'slam', 'pass'] },
        rat: { ...body, team: 'monsters', skills: ['smash'] },
    },
    skills: {
        swing: attack('slash', { range: RANGE, arc: 3 }),
        thrust: attack('thrust', { range: 5, width: 1 }),
        slam: attack('slam', { range: RANGE, arc: 3 }),
        pass: {
            ...attack('thrust', { range: 5.5, width: 1 }),
            carries: { by: 'dash', speed: (at: number) => (at < 0.2 ? 20 : 0), steering: 'none' },
        },
        smash: { ...attack('slam', { range: 2, arc: 1 }), windup: 1 },
    },
} as unknown as Content;

const toRight: FindSweep = () => ({ way: 1, points: undefined });

type Told = Partial<EventOf<'hit'>>;
/** A hero, and rats around them. Time goes on tick by tick, as the server's picture does in a session. */
function meet(spots: readonly Vec2[]) {
    const world = createWorld();
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const rats = spots.map((spot) => spawnActor(world, content, 'rat', spot));
    const moments = createHitMoments(content);
    let time = 100;
    const show = (
        {
            events = [],
            arrived = [],
            gone = [],
            ties = [],
        }: {
            events?: SimEvent[];
            arrived?: TimedEvent[];
            gone?: Actor[];
            ties?: Tie[];
        } = {},
        { self = hero.id, sweep = toRight }: { self?: number; sweep?: FindSweep } = {},
    ) => {
        time++;
        const actors = structuredClone([hero, ...rats].filter((one) => !gone.includes(one)));
        const scene = { plainEntities: [], drops: [], ties };
        return moments.follow({ ...scene, time, actors, events, arrived }, self, sweep);
    };
    show();
    const use = (skill: string, more: Partial<EventOf<'skill'>> = {}): SimEvent => ({
        ...{ type: 'skill', actor: hero.id, kind: 'hero', skill },
        ...{ position: { x: 0, y: 0 }, facing: 0, ...more },
    });
    const hit = (target: Actor, more: Told = {}): SimEvent => ({
        ...{ type: 'hit', source: hero.id, target: target.id, amount: 20, damageType: 'physical' },
        ...{ attack: 'light', ...more },
    });
    /** In how many ticks each is seen to be hit. */
    const timeHits = (events: SimEvent[], options = {}) => {
        const seen = new Map<number, number>();
        for (let tick = 0; tick < 20; tick++)
            for (const event of show(tick === 0 ? { events } : {}, options).events)
                if (event.type === 'hit' && !seen.has(event.target)) seen.set(event.target, tick);
        return rats.map(({ id }) => seen.get(id));
    };
    return { hero, rats, show, use, hit, timeHits, now: () => time };
}

/** At so many radians from straight ahead, and so far away. */
const at = (angle: number, away = 1.5): Vec2 => ({
    x: Math.cos(angle) * away,
    y: Math.sin(angle) * away,
});

afterEach(() => tuning.reset());

describe('a hit is shown as the blade gets there', () => {
    it('from one side to the other, the way the weapon goes', () => {
        const spots = [at(-1.3), at(0), at(1.3)];
        const { rats, use, hit, timeHits } = meet(spots);
        const [first = NaN, second = NaN, third = NaN] = timeHits([
            use('swing'),
            ...rats.map((rat) => hit(rat)),
        ]);
        expect(first).toBeLessThan(second);
        expect(second).toBeLessThan(third);
        expect(third).toBeLessThanOrEqual(9);
        const back = meet(spots);
        const times = back.timeHits([back.use('swing'), ...back.rats.map((rat) => back.hit(rat))], {
            sweep: () => ({ way: -1, points: undefined }),
        });
        expect(times).toEqual([third, second, first]);
    });

    it('later further out, and never by more than 0.15 s', () => {
        const { rats, use, hit, timeHits } = meet([at(1.4, 1), at(1.4, 6.4)]);
        const all = [use('swing', { reach: 2 }), ...rats.map((rat) => hit(rat))];
        const [near = NaN, far = NaN] = timeHits(all);
        expect(near).toBeLessThan(far);
        expect(far).toBeLessThanOrEqual(9);
    });

    it('by how far along they stand for a thrust, and as its user gets there for a dash', () => {
        const spots = [at(0, 1), at(0, 4.8)];
        for (const skill of ['thrust', 'pass']) {
            const { hero, rats, use, hit, timeHits } = meet(spots);
            hero.action = { skill, elapsed: 12.5, executed: true, aim: { x: 9, y: 0 } };
            const [near = NaN, far = NaN] = timeHits([use(skill), ...rats.map((rat) => hit(rat))]);
            expect(near, skill).toBeLessThan(far);
            expect(far, skill).toBeLessThanOrEqual(9);
        }
    });

    it('and after that by whoever shares it, one after another along the lines between them', () => {
        const { rats, use, hit, timeHits } = meet([at(0), at(0, 7), at(0, 12), at(0.1, 14)]);
        for (const rat of rats) rat.buffs = { linked: { stacks: 1, ticksLeft: 99, source: 0 } };
        const [first] = rats;
        const [struck = NaN, near = NaN, , far = NaN] = timeHits([
            use('swing'),
            hit(first!),
            ...rats.slice(1).map((rat) => hit(rat, { cause: 'shared', from: first!.id })),
        ]);
        expect(struck).toBeGreaterThan(0);
        expect(near).toBeGreaterThanOrEqual(struck);
        expect(far).toBeGreaterThan(near);
        expect(far - struck).toBeLessThanOrEqual(10);
    });

    it('by whichever of two weapons is there first', () => {
        const { rats, use, hit, timeHits } = meet([at(-1.3), at(1.3)]);
        const both = [0, 1] as const;
        const times = timeHits(
            [
                ...both.map((hand) => use('swing', { hand })),
                ...rats.flatMap((rat) => both.map((hand) => hit(rat, { hand }))),
            ],
            {
                sweep: (_: number, isLeft: boolean) => ({
                    way: isLeft ? -1 : 1,
                    points: undefined,
                }),
            },
        );
        expect(times[0]).toBe(times[1]);
        expect(times[0]).toBeLessThanOrEqual(1);
    });

    it('sooner if the weapon itself is already past them', () => {
        const spots = [at(0), at(1.3)];
        const slow = meet(spots);
        const [, usual = NaN] = slow.timeHits([
            slow.use('swing'),
            ...slow.rats.map((rat) => slow.hit(rat)),
        ]);
        const { rats, use, hit, timeHits } = meet(spots);
        let ticks = 0;
        const times = timeHits([use('swing'), ...rats.map((rat) => hit(rat))], {
            // It gets to the last one within two ticks.
            sweep: () => ({ way: 1, points: ticks++ > 4 ? 1.4 : -1.5 }),
        });
        expect(times[1]).toBeLessThan(usual);
        expect(times[1]).toBeGreaterThan(0);
    });

    it('at once for what isn’t swung, for players, and as before if tuned so', () => {
        const slammed = meet([at(1.3)]);
        expect(slammed.timeHits([slammed.use('slam'), slammed.hit(slammed.rats[0]!)])).toEqual([0]);
        const { hero, rats, show } = meet([at(1.3)]);
        const own: SimEvent[] = [
            {
                type: 'skill',
                actor: rats[0]!.id,
                kind: 'rat',
                skill: 'swing',
                position: at(1.3),
                facing: 0,
            },
            {
                type: 'hit',
                source: rats[0]!.id,
                target: hero.id,
                amount: 5,
                damageType: 'physical',
            },
        ];
        expect(show({ events: own }).events).toEqual(own);
        tuning.set('hits.light.follows', 0);
        const before = meet([at(1.3)]);
        expect(before.timeHits([before.use('swing'), before.hit(before.rats[0]!)])).toEqual([0]);
    });
});

describe('until then', () => {
    /** The rules have the hit at once, and the actors come to it two ticks before its event. */
    const strike = (told: Told, change: (rat: Actor) => void, isDeadly = false) => {
        const met = meet([at(1.3)]);
        const rat = met.rats[0]!;
        const friend = { self: 999 };
        const events = [
            met.use('swing'),
            met.hit(rat, told),
            ...(isDeadly
                ? [
                      {
                          type: 'death',
                          actor: rat.id,
                          kind: 'rat',
                          position: rat.position,
                      } as SimEvent,
                  ]
                : []),
        ];
        const arrived = events.map((event) => ({ tick: met.now() + 3, event }));
        const gone = isDeadly ? [rat] : [];
        const frames = Array.from({ length: 30 }, (_, tick) => {
            if (tick === 0) change(rat);
            const frame = met.show(
                { gone, ...(tick === 0 && { arrived }), ...(tick === 2 && { events }) },
                friend,
            );
            return {
                rat: frame.actors.find(({ id }) => id === rat.id),
                types: frame.events.map(({ type }) => type),
            };
        });
        const shownAt = frames.findIndex(({ types }) => types.includes('hit'));
        expect(shownAt).toBeGreaterThan(3);
        return { frames, shownAt };
    };

    it('someone is as healthy as before', () => {
        const { frames, shownAt } = strike({}, (rat) => (rat.health = 80));
        const seen = frames.map(({ rat }) => rat?.health);
        expect(new Set(seen.slice(0, shownAt))).toEqual(new Set([100]));
        expect(new Set(seen.slice(shownAt))).toEqual(new Set([80]));
    });

    it('someone who dies of it still stands there, and then their death comes with it', () => {
        const { frames, shownAt } = strike({ amount: 100 }, () => {}, true);
        for (const { rat } of frames.slice(0, shownAt)) expect(rat?.health).toBeGreaterThan(0);
        for (const { rat } of frames.slice(shownAt)) expect(rat).toBeUndefined();
        expect(frames[shownAt]?.types).toEqual(['hit', 'death']);
    });

    it('someone goes on with the attack that it breaks off', () => {
        const world = meet([at(1.3)]);
        const rat = world.rats[0]!;
        rat.action = { skill: 'smash', elapsed: 20, executed: false, aim: { x: 0, y: 0 } };
        world.show();
        rat.action = null;
        const events = [world.use('swing'), world.hit(rat, { reels: 0.5 })];
        const [first, ...others] = [
            world.show({ events }),
            ...Array.from({ length: 12 }, () => world.show()),
        ].map((frame) => ({
            action: frame.actors.find(({ id }) => id === rat.id)?.action,
            isHit: frame.events.some(({ type }) => type === 'hit'),
        }));
        expect(first?.action?.skill).toBe('smash');
        const hitAt = others.findIndex(({ isHit }) => isHit);
        expect(hitAt).toBeGreaterThan(0);
        for (const { action } of others.slice(0, hitAt))
            expect(action?.elapsed).toBeGreaterThan(20);
        for (const { action } of others.slice(hitAt)) expect(action).toBeNull();
    });

    it('nobody has what it gives them, nor an effect on them', () => {
        const { hero, rats, use, hit, show } = meet([at(1.3)]);
        const rat = rats[0]!;
        const cut: SimEvent = {
            ...{ type: 'explosion', source: hero.id, kind: 'hero', skill: 'swing' },
            ...{ position: { ...rat.position }, radius: 0.7 },
        };
        rat.buffs = { cut: { ticksLeft: 60, stacks: 1, source: hero.id } };
        const frames = Array.from({ length: 12 }, (_, tick) =>
            show(tick === 0 ? { events: [use('swing'), hit(rat), cut] } : {}),
        );
        const find = (type: SimEvent['type']) =>
            frames.findIndex(({ events }) => events.some((event) => event.type === type));
        expect(find('hit')).toBeGreaterThan(2);
        expect(find('explosion')).toBe(find('hit'));
        for (const [index, { actors }] of frames.entries()) {
            const { buffs } = actors.find(({ id }) => id === rat.id)!;
            expect('cut' in buffs).toBe(index >= find('hit'));
        }
    });

    it('nothing is tied to them', () => {
        const { hero, rats, use, hit, show } = meet([at(1.3)]);
        const tie = {
            ...{ id: 5, kind: 'ribbon', owner: hero.id, since: 0, until: 999 },
            ...{ from: { actor: hero.id }, to: { actor: rats[0]!.id } },
        };
        const frames = Array.from({ length: 12 }, (_, tick) =>
            show({ ties: [tie], ...(tick === 0 && { events: [use('swing'), hit(rats[0]!)] }) }),
        );
        for (const { ties } of frames.slice(0, 3)) expect(ties).toEqual([]);
        const hitAt = frames.findIndex(({ events }) => events.some(({ type }) => type === 'hit'));
        expect(frames.findIndex(({ ties }) => ties.length > 0)).toBe(hitAt);
    });

    it('nobody is seen to be pushed by a skill, and then they catch up smoothly', () => {
        const start = at(1.3);
        const { rats, use, hit, show } = meet([start]);
        const rat = rats[0]!;
        const seen: number[] = [];
        let hitAt = -1;
        for (let tick = 0; tick < 40; tick++) {
            // Two metres in a fifth of a second.
            if (tick < 12) rat.position = { x: start.x + (tick + 1) / 6, y: start.y };
            const frame = show(tick === 0 ? { events: [use('swing'), hit(rat)] } : {});
            if (frame.events.some(({ type }) => type === 'hit')) hitAt = tick;
            seen.push((frame.actors.find(({ id }) => id === rat.id)?.position.x ?? 0) - start.x);
        }
        expect(hitAt).toBeGreaterThan(2);
        // No further than they could have walked.
        expect(seen[hitAt - 1]).toBeLessThan(hitAt * 0.09 + 0.01);
        expect(seen.at(-1)).toBeCloseTo(2, 1);
        const steps = seen.slice(1).map((now, index) => now - (seen[index] ?? 0));
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(-1e-6);
        expect(Math.max(...steps)).toBeLessThan(0.5);
    });

    it('our own hits aren’t given away by the server, if that is a tick ahead of us', () => {
        const { rats, use, hit, show, now } = meet([at(1.3)]);
        const rat = rats[0]!;
        const seen: { health: number | undefined; isHit: boolean }[] = [];
        for (let tick = 0; tick < 30; tick++) {
            if (tick === 0) rat.health = 80;
            const frame = show({
                ...(tick === 0 && { arrived: [{ tick: now() + 1, event: hit(rat) }] }),
                // Ours, which is another one that says the same.
                ...(tick === 2 && { events: [use('swing'), hit(rat)] }),
            });
            const { health } = frame.actors.find(({ id }) => id === rat.id) ?? {};
            seen.push({ health, isHit: frame.events.some(({ type }) => type === 'hit') });
        }
        const hitAt = seen.findIndex(({ isHit }) => isHit);
        expect(hitAt).toBeGreaterThan(4);
        for (const [index, { health }] of seen.entries())
            expect(health).toBe(index < hitAt ? 100 : 80);
    });
});
