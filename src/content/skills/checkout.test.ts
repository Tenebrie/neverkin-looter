import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../../tests/support/smallFight.ts';
import type { Content } from '../../sim/content.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { rollItem } from '../../sim/affixes.ts';
import { createRng } from '../../sim/rng.ts';
import type { Actor } from '../../sim/world.ts';
import { stray } from '../actors/stray.ts';
import { inTheWay, toppled } from '../obstacles.ts';
import { checkout } from './checkout.ts';

const dodge: Content['skills'][string] = {
    ...{ windup: 0, recovery: 0.3, moveFactor: 1, area: { range: 1, arc: 1 } },
    carries: { by: 'dash', speed: () => 12, steering: 'none' },
    execute() {},
};
const punch: Content['skills'][string] = {
    ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 3, arc: Math.PI * 2 } },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, 7);
    },
};

const push: Content['skills'][string] = {
    ...{ windup: 0, recovery: 0.5, moveFactor: 0, area: { range: 5, arc: Math.PI * 2 } },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.push(target, { x: 0, y: 2 }, 0.2);
    },
};
/** Nothing hits them for a second, wherever they stand. */
const vanish: Content['skills'][string] = {
    ...{ windup: 0, recovery: 1, dodges: 1, moveFactor: 0, area: { range: 1, arc: 1 } },
    execute() {},
};

/**
 * Someone can be put in the lane of a Stray, which has 100 health, bumps into people for 5 and tips them out for 20.
 * `launch` has one roll down its lane, once.
 */
function meet(changes: Partial<Content> = {}) {
    const player = { team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 } as const;
    const fight = createSmallFight({
        ...changes,
        actors: {
            stray: { ...stray, maxHealth: 100 },
            pusher: { ...player, maxHealth: 1000, skills: ['push'] },
            hero: { ...player, maxHealth: 1000, skills: ['dodge', 'punch', 'vanish'] },
            slippery: { ...player, maxHealth: 1000, stats: { evasion: 5 }, skills: [] },
        },
        skills: {
            ...{ dodge, punch, vanish, push },
            checkout: { ...checkout, windup: 0.8, values: { bump: 5, damage: 20, touch: 0.7 } },
        },
        buffs: { inTheWay, toppled: { ...toppled, seconds: 2 } },
    });
    const { spawn, control, run, events } = fight;
    const launch = (from: readonly [number, number] = [0, 0], facing = 0): Actor => {
        const cart = spawn('stray', from);
        cart.facing = facing;
        const aim = { x: from[0] + Math.cos(facing) * 9, y: from[1] + Math.sin(facing) * 9 };
        control(cart, () => ({ aim, ...(!cart.cooldowns['checkout'] && { skill: 1 }) }));
        return cart;
    };
    const runUntilCarried = (hero: Actor) => run(3, () => hero.carriedBy !== undefined);
    const hitsOn = ({ id }: Actor) =>
        events.flatMap((one) =>
            one.type === 'hit' && one.target === id ? [Math.round(one.amount)] : [],
        );
    return { ...fight, launch, runUntilCarried, hitsOn };
}

describe('Checkout', () => {
    it('takes the first one along, tips them out at the end, and only bumps the others', async () => {
        const { spawn, launch, run, runUntilCarried, hitsOn } = meet();
        const first = spawn('hero', [4, 0.4]);
        const second = spawn('hero', [7, -0.4]);
        const aside = spawn('hero', [5, 2.4]);
        const cart = launch();
        expect(await runUntilCarried(first)).toBe(true);
        await run(0.2);
        expect(first.position).toEqual(cart.position);
        await run(1.5);
        expect(first.carriedBy).toBeUndefined();
        expect(cart.position.x).toBeGreaterThan(9);
        expect(cart.position.x).toBeLessThan(11);
        expect(first.position.x).toBeCloseTo(cart.position.x + 1.4, 1);
        expect(second.position.x).toBeCloseTo(7, 1);
        expect(hitsOn(first)).toEqual([5, 20]);
        expect(hitsOn(second)).toEqual([5]);
        expect(hitsOn(aside)).toEqual([]);
        expect('toppled' in cart.buffs).toBe(false);
    });

    it('takes them where it goes whatever keys they press, but lets them hit back', async () => {
        const { spawn, launch, control, run, runUntilCarried, hitsOn } = meet();
        const hero = spawn('hero', [3, 0]);
        const cart = launch();
        await runUntilCarried(hero);
        control(hero, () => ({ move: { x: 0, y: 1 }, skill: 1 }));
        await run(0.3);
        expect(hero.position).toEqual(cart.position);
        expect(hitsOn(cart)).toContain(7);
    });

    it('loses whoever dodges out, and neither tips them out nor picks them up again', async () => {
        const { spawn, launch, control, run, runUntilCarried, hitsOn } = meet();
        const hero = spawn('hero', [3, 0]);
        launch();
        await runUntilCarried(hero);
        control(hero, () => ({ aim: { x: hero.position.x, y: 99 }, skill: 0 }));
        await run(0.05);
        expect(hero.carriedBy).toBeUndefined();
        control(hero, () => ({}));
        await run(2);
        expect(hero.position.y).toBeGreaterThan(2);
        expect(hitsOn(hero)).toEqual([5]);
    });

    it('passes whoever dodges it, and takes the next one', async () => {
        const { spawn, launch, control, run, hitsOn } = meet();
        const [hero, next] = [spawn('hero', [3, 0]), spawn('hero', [8, 0])];
        const cart = launch();
        await run(3, () => cart.action?.executed === true);
        control(hero, () => ({ skill: 2 }));
        await run(0.6);
        expect(hitsOn(hero)).toEqual([]);
        expect(next.carriedBy).toBe(cart.id);
    });

    it('passes whoever evades it, who needs one charge for that and no more', async () => {
        const { spawn, launch, run, hitsOn } = meet();
        const evader = spawn('slippery', [3, 0]);
        const next = spawn('hero', [8, 0]);
        const cart = launch();
        await run(3, () => next.carriedBy !== undefined);
        expect(next.carriedBy).toBe(cart.id);
        expect(evader.carriedBy).toBeUndefined();
        expect(hitsOn(evader)).toEqual([]);
        expect(evader.evasion?.spent).toBe(1);
    });

    it('carries only one, and nobody whom another one carries', async () => {
        const { spawn, launch, run, runUntilCarried, hitsOn } = meet();
        const hero = spawn('hero', [4, 0]);
        const [one, other] = [launch(), launch([8, 0], Math.PI)];
        await runUntilCarried(hero);
        const first = hero.carriedBy;
        const seen = new Set<number | undefined>();
        await run(2, () => {
            seen.add(hero.carriedBy);
            return false;
        });
        expect([one.id, other.id]).toContain(first);
        expect([...seen]).toEqual([first, undefined]);
        // Both bump into them, and one tips them out.
        expect(hitsOn(hero).sort()).toEqual([20, 5, 5]);
    });

    it('lets go of whoever dies on the way', async () => {
        const { spawn, launch, run, runUntilCarried } = meet();
        const hero = spawn('hero', [3, 0]);
        const cart = launch();
        await runUntilCarried(hero);
        hero.health = 0;
        await run(0.1);
        const { x } = hero.position;
        await run(1.5);
        expect(hero.carriedBy).toBeUndefined();
        expect(hero.position.x).toBeCloseTo(x, 1);
        expect(cart.position.x).toBeGreaterThan(9);
    });

    it('lets go where it dies', async () => {
        const { spawn, launch, run, runUntilCarried, hitsOn } = meet();
        const hero = spawn('hero', [3, 0]);
        const cart = launch();
        await runUntilCarried(hero);
        cart.health = 0;
        await run(1);
        expect(hero.carriedBy).toBeUndefined();
        expect(hero.position.x).toBeLessThan(5);
        expect(hitsOn(hero)).toEqual([5]);
    });

    it('lets go if it is thrown into the air on the way, and stops there', async () => {
        const { content, spawn, launch, run, runUntilCarried, hitsOn } = meet();
        const hero = spawn('hero', [3, 0]);
        const cart = launch();
        await runUntilCarried(hero);
        giveBuff(content, cart, 'airborne', hero.id);
        await run(2);
        expect(hero.carriedBy).toBeUndefined();
        expect(cart.position.x).toBeLessThan(6);
        expect(hitsOn(hero)).toEqual([5]);
        expect('toppled' in cart.buffs).toBe(false);
    });

    it('falls over at a wall, and tips them out there', async () => {
        const { spawn, launch, run, runUntilCarried, hitsOn } = meet({
            room: { width: 60, height: 60, props: [{ kind: 'house', position: { x: 7, y: 0 } }] },
            props: { house: { solid: { width: 2, depth: 6 }, isTall: true } },
        });
        const hero = spawn('hero', [3, 0]);
        const cart = launch();
        await runUntilCarried(hero);
        expect(await run(1, () => 'toppled' in cart.buffs)).toBe(true);
        expect(hero.carriedBy).toBeUndefined();
        expect(hero.position.x).toBeLessThan(6);
        expect(hitsOn(hero)).toEqual([5, 20]);
        await run(1.9);
        expect('toppled' in cart.buffs).toBe(true);
        await run(0.3);
        expect('toppled' in cart.buffs).toBe(false);
    });

    it('falls over when someone pushes it, and tips them out there', async () => {
        const { spawn, launch, control, run, runUntilCarried, hitsOn } = meet();
        const hero = spawn('hero', [3, 0]);
        const cart = launch();
        await runUntilCarried(hero);
        control(spawn('pusher', [cart.position.x + 3, 0]), () => ({ skill: 0 }));
        expect(await run(0.4, () => 'toppled' in cart.buffs)).toBe(true);
        expect(hero.carriedBy).toBeUndefined();
        expect(hitsOn(hero)).toEqual([5, 20]);
    });

    it('falls over when something of its own team has just got in the way', async () => {
        const { content, spawn, launch, run } = meet();
        const thing = spawn('stray', [6, 0]);
        thing.asleep = true;
        giveBuff(content, thing, 'inTheWay', thing.id);
        const cart = launch();
        expect(await run(2, () => 'toppled' in cart.buffs)).toBe(true);
        expect(cart.position.x).toBeLessThan(6);
    });

    it('takes a mount along with its rider, whichever of them it runs into, and tips out both', async () => {
        const { content, spawn, launch, control, run, runUntilCarried, hitsOn } = meet();
        const mount = spawn('warden', [3, 0], { body: 'cervitaur' });
        const rider = spawn('dancer', [3, 0.5]);
        const saddle = { id: 900, ...rollItem(content, 'highHorse', 1, 'common', createRng(1)) };
        mount.inventory = { bag: [], worn: { back: saddle } };
        control(rider, (tick) => (tick === 0 ? { ride: mount.id } : {}));
        await run(0.1);
        expect(rider.ridesOn).toBe(mount.id);
        [mount.health, rider.health] = [1000, 1000];
        const cart = launch();
        await runUntilCarried(mount);
        await run(0.2);
        expect([mount.position, rider.position]).toEqual([cart.position, cart.position]);
        await run(1.2);
        expect(mount.carriedBy).toBeUndefined();
        expect(rider.ridesOn).toBe(mount.id);
        expect(rider.position).toEqual(mount.position);
        expect([hitsOn(mount).length, hitsOn(rider).length]).toEqual([2, 2]);
    });
});
