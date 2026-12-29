import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth } from '../sim/actorStats.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { SimEvent } from '../sim/events.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, ActorInput, SkillSlot, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as game } from './gameContent.ts';

const { sapflow } = game.skills;
/** Fixed, whatever the game has. */
const content = {
    ...game,
    room: { width: 80, height: 80 },
    skills: {
        ...game.skills,
        sapflow: { ...sapflow, values: { healing: 0.3, later: 0.1, reach: 12 } },
    },
    classes: {
        ...game.classes,
        warden: { ...game.classes.warden, skills: ['sapflow'], opensAt: {} },
    },
};
const STILL = { x: 0, y: 0 };
const HURT = 0.4;

function setUp() {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const add = (kind: string, x: number, y = 0, share = HURT) => {
        const actor = spawnActor(world, content, kind, { x, y });
        actor.health = getMaxHealth(content, actor) * share;
        return actor;
    };
    const warden = add('warden', 0);
    const events: SimEvent[] = [];
    const run = async (ticks: number, input: Partial<ActorInput> = {}, other?: [Actor, Vec2]) => {
        for (let tick = 0; tick < ticks; tick++) {
            const inputs = new Map([[warden.id, { move: STILL, aim: STILL, ...input }]]);
            if (other) inputs.set(other[0].id, { move: other[1], aim: STILL });
            events.push(...(await simulation.step(inputs)));
        }
    };
    const isUsing = () => warden.action !== null;
    /** Uses it once, until just after it has taken effect. */
    const strike = async (aim: Vec2, other?: [Actor, Vec2]) => {
        giveBuff(content, warden, 'sap', warden.id, { stacks: 100 });
        await run(1, { aim, skill: 0 as SkillSlot }, other);
        for (let tick = 0; tick < 60 && !warden.action?.executed; tick++)
            await run(1, { aim }, other);
        expect(isUsing()).toBe(true);
    };
    const listHealed = () =>
        world.actors.filter(({ buffs }) => 'sapflowing' in buffs).map(({ id }) => id);
    const listStruck = () =>
        events.flatMap((event) => (event.type === 'explosion' ? [event.position] : []));
    return { world, warden, events, add, run, strike, listHealed, listStruck };
}
const shareOf = (one: Actor) => one.health / getMaxHealth(content, one);

describe('Sapflow', () => {
    it('strikes her and the ally closest to the cursor, however far from it, and nobody else', async () => {
        const { warden, add, strike, listHealed, listStruck } = setUp();
        const [near, far] = [add('hexdealer', 3), add('dancer', 8)];
        await strike({ x: 40, y: 6 });
        expect(listHealed().toSorted()).toEqual([warden.id, far.id].toSorted());
        expect(listStruck()).toEqual([warden.position, far.position]);
        expect(near.buffs).not.toHaveProperty('sapflowing');
    });

    it('restores most of it at once, and the rest over time, twice as much if used again', async () => {
        const { warden, add, run, strike } = setUp();
        const friend = add('hexdealer', 5);
        // Everyone recovers a little by themselves.
        const other = add('hexdealer', 30);
        await strike({ x: 5, y: 0 });
        for (const one of [warden, friend]) expect(shareOf(one)).toBeCloseTo(HURT + 0.2, 1);
        await run(7 * 60);
        expect(shareOf(friend) - shareOf(other)).toBeCloseTo(0.3, 2);

        for (const one of [friend, other]) one.health = getMaxHealth(content, one) * 0.1;
        await strike({ x: 5, y: 0 });
        await run(70);
        await strike({ x: 5, y: 0 });
        expect(shareOf(friend) - shareOf(other)).toBeLessThan(0.45);
        await run(7 * 60);
        expect(shareOf(friend) - shareOf(other)).toBeCloseTo(0.6, 2);
    });

    it('goes to someone hurt before someone closer to the cursor who isn’t, or else to them', async () => {
        const { add, strike, run } = setUp();
        const [whole, hurt] = [add('hexdealer', 8, 0, 1), add('dancer', -6, 3)];
        await strike({ x: 8, y: 0 });
        expect(hurt.buffs).toHaveProperty('sapflowing');
        expect(whole.buffs).not.toHaveProperty('sapflowing');
        await run(70);
        hurt.health = 0;
        await run(1);
        await strike({ x: 8, y: 0 });
        expect(whole.buffs).toHaveProperty('sapflowing');
    });

    it('goes to a player rather than to a copy that The Fool left, which is always hurt', async () => {
        const { add, strike } = setUp();
        const copy = add('foolWoman', 5);
        copy.summoned = true;
        const friend = add('hexdealer', -5, 0, 1);
        await strike({ x: 5, y: 0 });
        expect(copy.buffs).not.toHaveProperty('sapflowing');
        expect(friend.buffs).toHaveProperty('sapflowing');
    });

    it.each([
        ['alone', undefined],
        ['with everyone out of reach', 14],
    ])('heals only her %s', async (_, x) => {
        const { warden, add, strike, listHealed } = setUp();
        const friend = x === undefined ? undefined : add('hexdealer', x);
        await strike({ x: 14, y: 0 });
        expect(listHealed()).toEqual([warden.id]);
        expect(shareOf(warden)).toBeCloseTo(HURT + 0.2, 1);
        expect(friend?.buffs ?? {}).not.toHaveProperty('sapflowing');
    });

    it('meets an ally who runs, where they are by then', async () => {
        const { add, strike, listStruck } = setUp();
        const friend = add('hexdealer', 4);
        const { x } = friend.position;
        await strike({ x: 4, y: 0 }, [friend, { x: 0, y: 1 }]);
        expect(friend.position.y).toBeGreaterThan(0.3);
        expect(friend.position.x).toBeCloseTo(x);
        expect(friend.buffs).toHaveProperty('sapflowing');
        const [, struck] = listStruck();
        expect(Math.hypot((struck?.x ?? 0) - 4, (struck?.y ?? 0) - friend.position.y)).toBeLessThan(
            0.2,
        );
    });

    it.each(['dies', 'leaves'])(
        'goes to the next one if someone %s while she casts',
        async (how) => {
            const { world, warden, add, run, listHealed } = setUp();
            const [first, second] = [add('hexdealer', 5), add('dancer', -5)];
            giveBuff(content, warden, 'sap', warden.id, { stacks: 100 });
            await run(1, { aim: { x: 5, y: 0 }, skill: 0 });
            expect(warden.action?.executed).toBe(false);
            if (how === 'dies') first.health = 0;
            else world.actors = world.actors.filter((one) => one !== first);
            await run(30, { aim: { x: 5, y: 0 } });
            expect(listHealed().toSorted()).toEqual([warden.id, second.id].toSorted());
        },
    );
});
