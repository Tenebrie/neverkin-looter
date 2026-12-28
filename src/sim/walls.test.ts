import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { giveBuff } from './buffs.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { createGround } from './ground.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, ActorInput, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const theme = { hot: 0, main: 0, deep: 0 };
const base = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 1000 };
const skills = ['swing', 'arrow', 'lance', 'lob', 'slam', 'aura', 'curse', 'pact', 'dash'];
const hero: ActorDef = { ...base, team: 'players', skills };
const all = Math.PI * 2;
const quick = { windup: 0, recovery: 0.6, moveFactor: 0, area: { range: 4, arc: all } };

/** Flies along x in steps of 0.5, and bursts where it ends. */
const fly = (pierces: boolean): SkillDef => ({
    ...quick,
    async execute(ctx) {
        const { x, y } = ctx.user.position;
        const ahead = Math.sign(ctx.aim.x - x);
        const met = new Set<number>();
        let from = { x, y };
        for (let flown = 0.5; flown <= 8; flown += 0.5) {
            const at = { x: x + ahead * flown, y };
            const hits = { by: 'projectile', damage: 10, pierces } as const;
            for (const target of ctx.opponents(at, 0.3, { from, hits })) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                void ctx.damage(target, 10, { direct: true });
                if (!pierces) return;
            }
            const end = ctx.getEnd(at);
            if (!pierces && end !== at) {
                void ctx.explode(end, 1, 10);
                return;
            }
            from = at;
            await ctx.wait(0.02);
        }
    },
});

const content: Content = {
    room: { width: 60, height: 60, props: [{ kind: 'house', position: { x: 10, y: 0 } }] },
    actors: {
        hero,
        healer: { ...hero, types: { life: 1 } },
        friend: { ...hero, skills: [] },
        rat: { ...base, team: 'monsters', skills },
        giant: { ...base, radius: 1.5, team: 'monsters', skills: [] },
    },
    props: {
        house: { solid: { width: 2, depth: 4 }, isTall: true },
        pillar: { solid: 0.8, isTall: true },
        post: { solid: 0.4, isTall: true },
        barrel: { solid: 0.8 },
    },
    skills: {
        swing: {
            ...quick,
            execute(ctx) {
                for (const target of ctx.targets({ by: 'body', damage: 10 }))
                    void ctx.damage(target, 10);
            },
        },
        arrow: fly(false),
        lance: fly(true),
        lob: {
            ...quick,
            async execute(ctx) {
                await ctx.telegraph(ctx.aim, 1.5, 0.1, { from: { ...ctx.user.position } });
                void ctx.explode(ctx.aim, 1.5, 10);
            },
        },
        slam: { ...quick, execute: (ctx) => void ctx.explode(ctx.user.position, 4, 10) },
        aura: {
            ...quick,
            execute(ctx) {
                for (const target of ctx.opponents(ctx.aim, 2)) ctx.give(target, 'marked');
            },
        },
        curse: {
            ...quick,
            execute(ctx) {
                for (const target of ctx.opponents(ctx.user.position, 4))
                    ctx.give(target, 'cursed');
            },
        },
        pact: { ...quick, execute: (ctx) => ctx.tie('rope', ctx.user, ctx.aim) },
        dash: {
            ...quick,
            carries: { by: 'dash', speed: () => 10, steering: 'none' },
            async execute(ctx) {
                const met = new Set<number>();
                let from = { ...ctx.user.position };
                while (ctx.isInUse()) {
                    await ctx.wait(0.02);
                    const { position } = ctx.user;
                    for (const target of ctx.opponents(position, 1, { from })) {
                        if (met.has(target.id)) continue;
                        met.add(target.id);
                        void ctx.damage(target, 10, { direct: true });
                    }
                    from = { ...position };
                }
            },
        },
        blast: { ...quick, outlivesUser: true, execute: (ctx) => void ctx.explode(ctx.aim, 2, 10) },
    },
    buffs: {
        marked: { seconds: 9 },
        cursed: { seconds: 0.2, burstsInto: 'blast' },
        ill: { seconds: 9, react: { pulse: (ctx) => ctx.wear(ctx.self, 1) } },
    },
    ties: {
        rope: { seconds: 5, theme, vfx: { style: 'ribbon' } },
        seam: { seconds: 5, theme, vfx: { style: 'ribbon' }, shares: 0.5 },
    },
    damageTypes: {
        ...{ physical: { name: 'Physical', theme }, kinetic: { name: 'Kinetic', theme } },
        ...{ fire: { name: 'Fire', theme }, cold: { name: 'Cold', theme } },
        ...{ static: { name: 'Static', theme }, nature: { name: 'Nature', theme } },
        ...{ force: { name: 'Force', theme }, spirit: { name: 'Spirit', theme } },
        life: { name: 'Life', theme, heals: 0.1 },
    },
    items: {
        bomb: {
            ...{ name: 'Bomb', icon: '', shape: ['#'], wornOn: 'hands' },
            react: { update: (ctx) => ctx.explode(ctx.self.position, 4, 10, { fire: 1 }) },
        },
    },
};

const at = (x: number, y: number): Vec2 => ({ x: 1000 + x, y: 1000 + y });
/** Two rooms with a wall between, from x = 5 to 6. */
const CLOSED = [
    '###########',
    '#....#....#',
    '#....#....#',
    '#....#....#',
    '#....#....#',
    '###########',
];
/** The same, but one can walk around the wall, which ends at y = 3. */
const CORNER = [
    '###########',
    '#....#....#',
    '#....#....#',
    '#.........#',
    '#.........#',
    '###########',
];
const OPEN = CLOSED.map((row, y) => (y % 5 === 0 ? row : '#.........#'));

function setUp(rows: readonly string[], props: { kind: string; position: Vec2 }[] = []) {
    const world = createWorld(1);
    const dungeon = { origin: at(0, 0), cell: 1, rows, entrance: at(2, 2) };
    world.rift = { openedAt: 0, dungeon, props };
    const simulation = createSimulation(content, world, strictHost);
    const events: SimEvent[] = [];
    const add = (kind: string, position: Vec2): Actor => {
        const actor = spawnActor(world, content, kind, position);
        actor.health = 500;
        return actor;
    };
    const run = async (user: Actor, skill: string | undefined, aim: Vec2, seconds = 0.8) => {
        for (let tick = 0; tick < seconds * 60; tick++) {
            const slot = skill !== undefined && tick === 0 ? skills.indexOf(skill) : undefined;
            const input = { move: { x: 0, y: 0 }, aim, ...(slot !== undefined && { skill: slot }) };
            events.push(...(await simulation.step(new Map([[user.id, input]]))));
        }
    };
    const count = (type: SimEvent['type'], target: Actor) =>
        events.filter(
            (event) => event.type === type && 'target' in event && event.target === target.id,
        ).length;
    return { world, simulation, add, run, events, count };
}

const ATTACKS = ['swing', 'arrow', 'lance', 'lob', 'slam', 'dash'];

describe('a wall between two rooms', () => {
    const attack = async (rows: readonly string[], skill: string, users: [string, string]) => {
        const { add, run, count } = setUp(rows);
        const user = add(users[0], at(4.3, 2.5));
        const target = add(users[1], at(6.7, 2.5));
        await run(user, skill, target.position);
        return count('hit', target);
    };

    it.each(ATTACKS)('stops %s, of players and of monsters', async (skill) => {
        for (const users of [
            ['hero', 'rat'],
            ['rat', 'hero'],
        ] as [string, string][]) {
            expect(await attack(OPEN, skill, users)).toBe(1);
            expect(await attack(CLOSED, skill, users)).toBe(0);
        }
    });

    it.each(['swing', 'arrow', 'lance', 'lob', 'slam'])(
        'stops the healing of allies by %s',
        async (skill) => {
            const heal = async (rows: readonly string[]) => {
                const { add, simulation, count } = setUp(rows);
                const healer = add('healer', at(4.3, 2.5));
                const friend = add('friend', at(6.7, 2.5));
                for (let tick = 0; tick < 48; tick++) {
                    const input = {
                        ...{ move: { x: 0, y: 0 }, aim: friend.position, ally: friend.id },
                        ...(tick === 0 && { skill: skills.indexOf(skill) }),
                    };
                    // What it says about others is asked of the world, so events are enough.
                    const happened = await simulation.step(new Map([[healer.id, input]]));
                    if (happened.some((one) => one.type === 'heal' && one.target === friend.id))
                        return true;
                }
                return count('heal', friend) > 0;
            };
            expect(await heal(OPEN)).toBe(true);
            expect(await heal(CLOSED)).toBe(false);
        },
    );

    it('ends a shot, which bursts there', async () => {
        const { add, run, events, count } = setUp(CLOSED);
        const user = add('hero', at(2, 2.5));
        const beside = add('rat', at(4.4, 3.6));
        const behind = add('rat', at(6.6, 2.5));
        await run(user, 'arrow', at(9, 2.5));
        const [burst] = events.filter((event) => event.type === 'explosion');
        expect(burst?.position.x).toBeCloseTo(1004.95);
        expect(burst?.position.y).toBeCloseTo(1002.5);
        expect([count('hit', beside), count('hit', behind)]).toEqual([1, 0]);
    });

    it('stops what is thrown beyond it, which warns and lands before it', async () => {
        const { add, run, events, count } = setUp(CLOSED);
        const user = add('rat', at(2, 2.5));
        const [near, far] = [add('hero', at(4.4, 1.6)), add('hero', at(7.5, 2.5))];
        await run(user, 'lob', at(7.5, 2.5));
        for (const type of ['telegraph', 'explosion'] as const) {
            const [event] = events.filter((one) => one.type === type);
            expect(event && 'position' in event && event.position.x).toBeCloseTo(1004.95);
        }
        expect([count('hit', near), count('hit', far)]).toEqual([1, 0]);
    });

    it('keeps a zone on its own side, wherever it was aimed', async () => {
        const { add, run } = setUp(CLOSED);
        const user = add('hero', at(3, 2.5));
        const [near, far] = [add('rat', at(4.4, 1.6)), add('rat', at(6.6, 2.5))];
        await run(user, 'aura', at(7, 2.5));
        expect(['marked' in near.buffs, 'marked' in far.buffs]).toEqual([true, false]);
    });

    it('stops what goes off on someone, but not because of where its giver is by then', async () => {
        const { add, run, count } = setUp(CLOSED);
        const user = add('hero', at(2, 2.5));
        const cursed = add('rat', at(4.4, 2.5));
        const behind = add('rat', at(6.6, 2.5));
        await run(user, 'curse', at(3, 2.5), 0.05);
        user.position = at(8, 2.5);
        await run(user, undefined, at(3, 2.5), 0.4);
        expect([count('hit', cursed), count('hit', behind)]).toEqual([1, 0]);
    });

    it('stops what items set off', async () => {
        const { simulation, add, count, events } = setUp(CLOSED);
        const wearer = add('hero', at(4.3, 2.5));
        wearer.inventory = { bag: [], worn: { hands: { id: 9, kind: 'bomb' } } };
        const [near, far] = [add('rat', at(3, 2.5)), add('rat', at(6.7, 2.5))];
        events.push(...(await simulation.step(new Map())));
        expect([count('hit', near), count('hit', far)]).toEqual([1, 0]);
    });

    it('ends a rope that is thrown at the ground beyond it', async () => {
        const { world, add, run } = setUp(CLOSED);
        await run(add('hero', at(3, 2.5)), 'pact', at(8, 2.5), 0.1);
        const [rope] = world.ties ?? [];
        expect(rope && 'spot' in rope.to && rope.to.spot.x).toBeCloseTo(1004.95);
    });

    it('stops nothing that is no attack: what is shared by a tie, or lasts', async () => {
        const { world, add, run } = setUp(CLOSED);
        const user = add('hero', at(3, 2.5));
        const [near, far, ill] = [
            add('rat', at(4.4, 2.5)),
            add('rat', at(6.6, 2.5)),
            add('rat', at(8, 2.5)),
        ];
        const ends = { from: { actor: near.id }, to: { actor: far.id } };
        world.ties = [{ id: 99, kind: 'seam', owner: user.id, ...ends, since: 0, until: 600 }];
        giveBuff(content, ill, 'ill', user.id);
        await run(user, 'swing', near.position);
        expect([near.health, far.health]).toEqual([490, 495]);
        expect(ill.health).toBeLessThan(500);
    });

    it('decides for a player by where they say they were', async () => {
        const answer = async (rows: readonly string[]) => {
            const { simulation, add, count, events } = setUp(rows);
            const rat = add('rat', at(4.3, 2.5));
            const player = add('hero', at(6.7, 2.5));
            simulation.addJudge(player.id);
            const still = { move: { x: 0, y: 0 }, aim: player.position };
            for (let tick = 0; tick < 5; tick++) {
                const asked = events.flatMap((one) => (one.type === 'incoming' ? [one.hitId] : []));
                const position = { ...player.position };
                const verdicts = asked.map((hitId) => ({ hitId, position }));
                const skill = tick === 0 ? { skill: 0 as const } : {};
                const inputs = new Map<number, ActorInput>([
                    [rat.id, { ...still, ...skill }],
                    [player.id, { ...still, verdicts }],
                ]);
                events.push(...(await simulation.step(inputs)));
            }
            return count('hit', player);
        };
        expect(await answer(OPEN)).toBe(1);
        expect(await answer(CLOSED)).toBe(0);
    });
});

describe('a corner', () => {
    it('leaves those open who stick out from behind it, and hides the others', async () => {
        const hit = async (y: number, skill: string) => {
            const { add, run, count } = setUp(CORNER);
            const user = add('hero', at(4.4, 3.5));
            const target = add('rat', at(6.6, y));
            await run(user, skill, at(9, 3.5));
            return count('hit', target);
        };
        for (const skill of ['swing', 'slam']) {
            expect(await hit(3.2, skill)).toBe(1);
            // Its middle is hidden, but not all of it.
            expect(await hit(2.8, skill)).toBe(1);
            expect(await hit(1.6, skill)).toBe(0);
        }
        expect(await hit(2.8, 'arrow')).toBe(1);
        expect(await hit(1.6, 'arrow')).toBe(0);
    });

    it('is no way past for a shot whose user has walked around it since', async () => {
        const { add, simulation, count, events } = setUp(CORNER);
        const user = add('hero', at(2, 1.5));
        const target = add('rat', at(8, 1.5));
        const still = { move: { x: 0, y: 0 }, aim: at(9, 1.5) };
        events.push(...(await simulation.step(new Map([[user.id, { ...still, skill: 2 }]]))));
        user.position = at(8, 3.5);
        for (let tick = 0; tick < 40; tick++)
            events.push(...(await simulation.step(new Map([[user.id, still]]))));
        expect(count('hit', target)).toBe(0);
    });
});

describe('what stands in a room', () => {
    const shoot = async (prop: string, target: { kind: string; y?: number }, skill = 'arrow') => {
        const { add, run, count } = setUp(OPEN, [{ kind: prop, position: at(5, 2.5) }]);
        const user = add('hero', at(3.6, 2.5));
        const other = add(target.kind, at(6.8, target.y ?? 2.5));
        await run(user, skill, at(7.5, 2.5));
        return count('hit', other);
    };

    it('stops attacks if it is tall, and nothing if it is low', async () => {
        for (const skill of ['swing', 'arrow', 'lance', 'lob', 'slam']) {
            expect(await shoot('pillar', { kind: 'rat' }, skill), skill).toBe(0);
            expect(await shoot('barrel', { kind: 'rat' }, skill), skill).toBe(1);
        }
    });

    it('doesn’t hide someone wider than it', async () => {
        expect(await shoot('post', { kind: 'rat' }, 'swing')).toBe(0);
        expect(await shoot('post', { kind: 'giant' }, 'swing')).toBe(1);
    });

    it('stops attacks in the town as well, where it is tall', async () => {
        const world = createWorld(1);
        const simulation = createSimulation(content, world, strictHost);
        const hit = async (x: number, y: number) => {
            const user = spawnActor(world, content, 'hero', { x: x - 2, y });
            const target = spawnActor(world, content, 'rat', { x: x + 1.6, y });
            const input = { move: { x: 0, y: 0 }, aim: target.position, skill: 0 as const };
            const events = await simulation.step(new Map([[user.id, input]]));
            world.actors = [];
            return events.some(({ type }) => type === 'hit');
        };
        expect(await hit(10, 0)).toBe(false);
        expect(await hit(10, 8)).toBe(true);
    });
});

describe('a line of sight', () => {
    const plain = (rows: readonly string[], props: { kind: string; position: Vec2 }[] = []) =>
        createGround(content, {
            rift: { dungeon: { origin: at(0, 0), cell: 1, rows, entrance: at(2, 2) }, props },
            plainEntities: [],
        });

    it('goes as far as there is no wall, in every direction', () => {
        const ground = plain(CLOSED);
        const middle = at(3, 3);
        for (const [x, y, endX, endY] of [
            [9, 3, 4.95, 3],
            [-3, 3, 1.05, 3],
            [3, 9, 3, 4.95],
            [3, -9, 3, 1.05],
        ] as const) {
            const end = ground.findStop(middle, at(x, y));
            expect(end.x).toBeCloseTo(1000 + endX);
            expect(end.y).toBeCloseTo(1000 + endY);
        }
        const near = at(4.5, 1.5);
        expect(ground.findStop(middle, near)).toBe(near);
        expect(ground.findStop(middle, middle)).toBe(middle);
    });

    it('goes over floor that something low takes up, as crates do', () => {
        const over = (row: string) => plain(['#######', row, '#######']);
        const [from, to] = [at(1.5, 1.5), at(5.5, 1.5)];
        expect(over('#..x..#').findStop(from, to)).toBe(to);
        expect(over('#..x..#').sees(from, to, 0.3)).toBe(true);
        expect(over('#..#..#').findStop(from, to)).not.toBe(to);
    });

    it('is the same from both ends', () => {
        const ground = plain(CORNER, [{ kind: 'pillar', position: at(7.5, 3.5) }]);
        const spots = [1.5, 2.5, 3.5, 4.5].flatMap((y) =>
            [1.5, 3.1, 4.6, 6.4, 9.3].map((x) => at(x, y)),
        );
        const isClear = (from: Vec2, to: Vec2) => ground.findStop(from, to) === to;
        for (const one of spots)
            for (const other of spots) expect(isClear(one, other)).toBe(isClear(other, one));
    });

    it('begins also inside something tall, so that whoever got into it can still fight', () => {
        const pillar = at(3, 3);
        const ground = plain(CLOSED, [{ kind: 'pillar', position: pillar }]);
        const outside = at(4.5, 3);
        expect(ground.findStop(at(3.2, 3), outside)).toBe(outside);
        expect(ground.findStop(outside, at(1.5, 3)).x).toBeCloseTo(1003.85);
    });
});
