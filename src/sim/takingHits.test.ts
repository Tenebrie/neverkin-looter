import { describe, expect, it, vi } from 'vitest';
import { buildUpTo, giveBuff } from './buffs.ts';
import type { CombatHost, Hit } from './combat.ts';
import { createCombat } from './combat.ts';
import { createGroundSource } from './ground.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content } from './content.ts';
import type { SimEvent } from './events.ts';
import { getStats, listSources } from './stats.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, acceleration: 1, maxHealth: 100, moveSpeed: 1, skills: [] };
const monster: ActorDef = { ...body, team: 'monsters' };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...body,
            team: 'players',
            stats: { recentlyLonger: 1 },
            body: {
                size: { width: 1, height: 1 },
                slots: [
                    {
                        ...{ name: 'chest', label: 'Chest', takes: 'chest' },
                        at: { x: 0, y: 0 },
                        size: { width: 1, height: 1 },
                    },
                ],
            },
        },
        rat: monster,
        shielded: { ...monster, stats: { barrier: 4 } },
        slippery: { ...monster, stats: { evasion: 10 } },
        nailedDown: { ...monster, fixed: true },
    },
    skills: {},
    items: {
        coat: { name: 'Coat', icon: '', wornOn: 'chest', shape: ['#'], stats: { health: 20 } },
    },
    affixes: {
        ofRats: {
            ...{ name: 'of Rats', kind: 'suffix', family: 'rats', rollsOn: {}, tiers: [] },
            against: {
                text: '',
                holds: () => true,
                stats: (value: number) => ({ coldResistance: value }),
            },
        },
    },
    buffs: {
        chilled: { seconds: 8, maxStacks: 100 },
        frozen: { seconds: 2, builtUpBy: 'chilled', sparesPlayers: true },
        moved: { seconds: 2, lastsRecently: true },
        lively: { seconds: 2 },
    },
};

function setUp(host: Partial<CombatHost> = {}) {
    const world = createWorld(1);
    const events: SimEvent[] = [];
    const combat = createCombat(
        content,
        world,
        { emit: (event) => events.push(event), ...host },
        createGroundSource(content),
    );
    const add = (kind: string, x = 0) => spawnActor(world, content, kind, { x, y: 0 });
    return { world, combat, events, add };
}

describe('taking a hit', () => {
    it('costs only the health that the barrier didn’t take', () => {
        const { combat, events, add } = setUp();
        const target = add('shielded');
        target.barrier = 4;
        combat.attack({ source: 0, target, amount: 10 }, () => {});
        expect(target.health).toBe(94);
        expect(events).toMatchObject([{ type: 'hit', amount: 10, shielded: 4 }]);
        combat.attack({ source: 0, target, amount: 10 }, () => {});
        expect(target.health).toBe(84);
        expect(events[1]).not.toHaveProperty('shielded');
    });

    it('goes by who dealt it, for defences against some', () => {
        const { combat, add } = setUp();
        const rat = add('rat');
        const takeFrom = (source: number) => {
            const hero = add('hero');
            const affixes = [{ id: 'ofRats', value: 50 }];
            hero.inventory = { bag: [], worn: { chest: { id: 1, kind: 'coat', affixes } } };
            const before = hero.health;
            combat.attack({ source, target: hero, amount: 10, types: { cold: 1 } }, () => {});
            return before - hero.health;
        };
        expect(takeFrom(rat.id)).toBeCloseTo(5);
        const nobody = 999;
        expect(takeFrom(nobody)).toBeCloseTo(10);
    });

    it('tells its types how much of the hit they were, next to what heals', () => {
        const onTypes = vi.fn<NonNullable<CombatHost['onTypes']>>();
        const { combat, add } = setUp({ onTypes });
        const types = { cold: 0.25, fire: 0.25, life: 0.5 };
        combat.attack({ source: 0, target: add('rat'), amount: 20, types }, () => {});
        expect(onTypes.mock.calls[0]?.[2]).toEqual({
            cold: { amount: 5, share: 0.25 },
            fire: { amount: 5, share: 0.25 },
        });
    });

    it('misses whoever died before they could answer, also once they are back', () => {
        const { combat, add } = setUp();
        const [hero, rat] = [add('hero'), add('rat', 1)];
        combat.addJudge(hero.id);
        const results: Hit[] = [];
        const area = { position: rat.position, facing: Math.PI, range: 3, arc: Math.PI * 2 };
        const waiting = combat.attack(
            { source: rat.id, target: hero, amount: 10, area },
            (result) => results.push(result),
        );
        expect(waiting).toBeUndefined();
        combat.attack({ source: rat.id, target: hero, amount: 1000 }, () => {});
        expect(results).toEqual([{ landed: false, amount: 0 }]);
        hero.health = 100;
        combat.judge(hero, { hitId: 1, position: hero.position });
        expect(hero.health).toBe(100);
        expect(results).toHaveLength(1);
    });

    it('doesn’t move what is fixed', () => {
        const { combat, add } = setUp();
        const [rat, post] = [add('rat'), add('nailedDown')];
        expect(combat.push(rat, { x: 2, y: 0 }, 0.5)).toBe(true);
        expect(combat.push(post, { x: 2, y: 0 }, 0.5)).toBe(false);
        expect(rat.drag).toBeTruthy();
        expect(post.drag).toBeFalsy();
    });
});

describe('evading a hit', () => {
    const createHost = () => ({
        onHit: vi.fn(),
        onHurt: vi.fn(),
        onTypes: vi.fn<NonNullable<CombatHost['onTypes']>>(),
        onLanded: vi.fn(),
    });

    it('completely means that it never landed, so nobody hears of it and nothing follows', () => {
        const host = createHost();
        const { combat, events, add } = setUp(host);
        const target = add('slippery');
        const hit = combat.attack({ source: 7, target, amount: 20 }, () => {});
        expect(hit).toEqual({ landed: false, amount: 0, evaded: true });
        expect(target.health).toBe(100);
        expect(events).toEqual([{ type: 'evade', source: 7, target: target.id, amount: 20 }]);
        for (const listener of Object.values(host)) expect(listener).not.toHaveBeenCalled();
    });

    it('in part leaves as much less of its status, as an amount and as a share', () => {
        const host = createHost();
        const { combat, events, add } = setUp(host);
        const target = add('slippery');
        combat.attack({ source: 7, target, amount: 40, types: { cold: 1 } }, () => {});
        expect(target.health).toBe(80);
        expect(events).toMatchObject([{ type: 'hit', amount: 20, evaded: 20 }]);
        expect(host.onTypes.mock.calls[0]?.[2]).toEqual({ cold: { amount: 20, share: 0.5 } });
        // Without a charge left, all of it is there.
        combat.attack({ source: 7, target, amount: 40, types: { cold: 1 } }, () => {});
        expect(events[1]).not.toHaveProperty('evaded');
        expect(host.onTypes.mock.calls[1]?.[2]).toEqual({ cold: { amount: 40, share: 1 } });
    });

    it('is not for what is already through the defences, nor for what lasts', () => {
        const { combat, add } = setUp();
        const target = add('slippery');
        combat.attack({ source: 7, target, amount: 5, defended: true }, () => {});
        combat.wear(target, 5, 7);
        expect(target.health).toBe(90);
        expect(target.evasion).toBeUndefined();
    });
});

describe('statuses', () => {
    it('that spare players only ever build up on them', () => {
        const { add } = setUp();
        const [hero, rat] = [add('hero'), add('rat')];
        for (const actor of [hero, rat])
            for (let hit = 0; hit < 3; hit++)
                buildUpTo(content, actor, 'frozen', 0, { amount: 40.4 });
        expect(rat.buffs).toHaveProperty('frozen');
        expect(hero.buffs).not.toHaveProperty('frozen');
        expect(hero.buffs['chilled']?.stacks).toBe(100);
    });

    it('that say what was recent last longer for whoever has more of it', () => {
        const hero = setUp().add('hero');
        giveBuff(content, hero, 'moved', hero.id);
        giveBuff(content, hero, 'lively', hero.id);
        expect(hero.buffs['moved']?.ticksLeft).toBe(3 * TICK_RATE);
        expect(hero.buffs['lively']?.ticksLeft).toBe(2 * TICK_RATE);
    });
});

it('names every source of a stat, which add up to it', () => {
    const hero = setUp().add('hero');
    hero.inventory = { bag: [], worn: { chest: { id: 1, kind: 'coat' } } };
    expect(listSources(content, hero, 'health')).toEqual([{ name: 'Coat', value: 20 }]);
    expect(getStats(content, hero).health).toBe(20);
});
