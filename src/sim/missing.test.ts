import { describe, expect, it } from 'vitest';
import { getMissChance } from './actorStats.ts';
import { giveBuff } from './buffs.ts';
import type { Attack, Hit } from './combat.ts';
import { createCombat } from './combat.ts';
import type { ActorDef, Content } from './content.ts';
import type { SimEvent } from './events.ts';
import { createGroundSource } from './ground.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, acceleration: 1, maxHealth: 1000, moveSpeed: 1, skills: [] };
const monster: ActorDef = { ...body, team: 'monsters' };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: { hero: { ...body, team: 'players' }, rat: monster, ogre: { ...monster, heavy: true } },
    skills: {},
    buffs: { dazzled: { misses: 0.4 }, dizzy: { misses: 0.5 }, sightless: { misses: 1 } },
};

function setUp() {
    const world = createWorld(1);
    const events: SimEvent[] = [];
    const emit = (event: SimEvent) => void events.push(event);
    const combat = createCombat(content, world, { emit }, createGroundSource(content));
    const add = (kind: string, ...buffs: string[]) => {
        const actor = spawnActor(world, content, kind, { x: 0, y: 0 });
        for (const buff of buffs) giveBuff(content, actor, buff, actor.id);
        return actor;
    };
    return { world, events, combat, add };
}

const around = { position: { x: 0, y: 0 }, facing: 0, range: 3, arc: Math.PI * 2 };

describe('missing', () => {
    it('has a chance from everything that causes it, and half of each for the heavy', () => {
        const { add } = setUp();
        const chanceOf = (kind: string, ...buffs: string[]) =>
            getMissChance(content, add(kind, ...buffs));
        expect(chanceOf('rat')).toBe(0);
        expect(chanceOf('rat', 'dazzled')).toBeCloseTo(0.4);
        expect(chanceOf('rat', 'dazzled', 'dizzy')).toBeCloseTo(0.7);
        expect(chanceOf('ogre', 'dazzled')).toBeCloseTo(0.2);
    });

    it('happens about as often as that, for each hit by itself', () => {
        const { combat, add } = setUp();
        const [source, target] = [add('rat', 'dazzled').id, add('hero')];
        const hits = Array.from({ length: 1000 }, () =>
            combat.attack({ source, target, amount: 0.001 }, () => {}),
        );
        const missed = hits.filter((hit) => !hit?.landed).length / hits.length;
        expect(missed).toBeGreaterThan(0.35);
        expect(missed).toBeLessThan(0.45);
    });

    it('does nothing to whoever it was meant for, and says so', () => {
        const { combat, events, add } = setUp();
        const [source, target] = [add('rat', 'sightless').id, add('hero')];
        const hit = combat.attack({ source, target, amount: 20 }, () => {});
        // Something that goes on is past them as well.
        expect(hit).toEqual({ landed: false, amount: 0, evaded: true });
        expect(target.health).toBe(1000);
        expect(events).toEqual([
            { type: 'evade', source, target: target.id, amount: 20, missed: true },
        ]);
    });

    it('is known to the player before it gets to them, and only counts where it would have', () => {
        const { combat, events, add } = setUp();
        const [source, target] = [add('rat', 'sightless').id, add('hero')];
        combat.addJudge(target.id);
        const results: Hit[] = [];
        const attack: Attack = { source, target, amount: 20, area: around };
        const ask = () => combat.attack(attack, (hit) => results.push(hit));
        expect(ask()).toBeUndefined();
        expect(events).toMatchObject([{ type: 'incoming', hitId: 1, missed: true }]);
        combat.judge(target, { hitId: 1, position: { x: 0, y: 0 } });
        expect(events[1]).toMatchObject({ type: 'evade', hitId: 1, missed: true });
        // From where it wouldn't have got to them, there is nothing to miss.
        ask();
        target.position = { x: 10, y: 0 };
        combat.judge(target, { hitId: 2, position: { x: 10, y: 0 } });
        expect(events).toHaveLength(3);
        expect(results).toEqual([
            { landed: false, amount: 0, evaded: true },
            { landed: false, amount: 0 },
        ]);
    });

    it('is only for skills, and rolls nothing for whoever can’t miss', () => {
        const { world, combat, add } = setUp();
        const target = add('hero');
        const before = JSON.stringify(world.rng);
        combat.attack({ source: add('rat').id, target, amount: 1 }, () => {});
        const blind = add('rat', 'sightless').id;
        for (const cause of ['strike', 'item', 'shared'] as const)
            combat.attack({ source: blind, target, amount: 1, cause }, () => {});
        expect(target.health).toBe(996);
        expect(JSON.stringify(world.rng)).toBe(before);
    });
});
