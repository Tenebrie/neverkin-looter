import { afterEach, describe, expect, it } from 'vitest';
import type { Content, SkillDef } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { SkillVfx } from '../../sim/vfx.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { Fan } from '../../sim/area.ts';
import type { EffectStyle, EffectView, SharedStyle } from '../render/renderer.ts';
import {
    EFFECT_FLIGHTS,
    EFFECT_SECONDS,
    END_SECONDS,
    SPENT_SECONDS,
    isFlyingStyle,
    QUILL_SPINES,
} from '../render/renderer.ts';
import { tuning } from '../tuning.ts';
import { createViewBuilder } from './viewBuilder.ts';

afterEach(() => tuning.reset());

const body = { radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 10, skills: [] };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: { hero: { ...body, team: 'players' }, dummy: { ...body, team: 'monsters' } },
    skills: {},
};
const origin = { x: 0, y: 0 };
const telegraph: SimEvent = {
    type: 'telegraph',
    source: 7,
    kind: 'hero',
    ability: 1,
    position: origin,
    radius: 2,
    seconds: 1,
};

function setup() {
    const builder = createViewBuilder(content);
    const areasAt = (time: number, shown: Actor[] = []) => builder.view(shown, origin, time).areas;
    return { builder, areasAt };
}

it('gives all enemies one colour for their health, and players that of their own', () => {
    const world = createWorld();
    const [hero, dummy] = [
        spawnActor(world, content, 'hero', origin),
        spawnActor(world, content, 'dummy', origin),
    ];
    const { actors } = createViewBuilder(content).view([hero, dummy], origin, 0);
    expect(actors.map(({ barColor }) => barColor === undefined)).toEqual([true, false]);
});

describe('telegraphs', () => {
    it('give way to a later one that replaces them, but only those of the same ability', () => {
        const { builder, areasAt } = setup();
        const at = (x: number) => ({ ...telegraph, position: { x, y: 0 } });
        builder.record([at(10), { ...at(50), ability: 2 }, { ...at(60), source: 8 }], 100);
        builder.record([{ ...at(90), replaces: true }], 101);
        const places = new Set(areasAt(102).map(({ position }) => position.x));
        expect([...places].sort()).toEqual([50, 60, 90]);
    });

    it('fill up and then disappear', () => {
        const { builder, areasAt } = setup();
        builder.record([telegraph], 100);
        expect(areasAt(115).map(({ radius }) => radius)).toEqual([2, 0.5]);
        expect(areasAt(145).map(({ radius }) => radius)).toEqual([2, 1.5]);
        expect(areasAt(260)).toEqual([]);
    });

    it('fade once they are over if they are ours, while those of enemies are gone with the danger', () => {
        const lastOf = (kind: string) => {
            const { builder, areasAt } = setup();
            builder.record([{ ...telegraph, kind }], 100);
            const total = (time: number) =>
                areasAt(time).reduce((sum, { opacity }) => sum + opacity, 0);
            return [159, 165, 175, 190].map(total);
        };
        const [full = 0, fading = 0, faint = 0, gone] = lastOf('hero');
        expect(full).toBeGreaterThan(fading);
        expect(fading).toBeGreaterThan(faint);
        expect(faint).toBeGreaterThan(0);
        expect(gone).toBe(0);
        expect(lastOf('dummy').slice(1)).toEqual([0, 0, 0]);
    });

    it('show no area for sudden attacks, but still what flies there', () => {
        const spit: SkillDef = {
            ...{ windup: 0, recovery: 0, moveFactor: 1, area: { range: 1, arc: 1 } },
            vfx: { flight: 'orb', isSudden: true },
            execute() {},
        };
        const builder = createViewBuilder({ ...content, skills: { spit } });
        const event = { ...telegraph, kind: 'dummy', skill: 'spit', from: { x: 5, y: 0 } };
        builder.record([event], 0);
        const { areas, effects } = builder.view([], origin, 10);
        expect(areas).toEqual([]);
        expect(effects).toMatchObject([{ style: 'orb' }]);
    });

    it('follow their target, and stay where it was last seen', () => {
        const { builder, areasAt } = setup();
        const target = spawnActor(createWorld(), content, 'dummy', { x: 3, y: 4 });
        builder.record([{ ...telegraph, follow: target.id }], 0);
        expect(areasAt(10, [target])[0]?.position).toEqual({ x: 3, y: 4 });
        expect(areasAt(20)[0]?.position).toEqual({ x: 3, y: 4 });
    });

    it('disappear only when their own ability is cancelled', () => {
        const { builder, areasAt } = setup();
        builder.record([telegraph], 0);
        builder.record([{ type: 'cancel', source: 7, ability: 2 }], 1);
        builder.record([{ type: 'cancel', source: 8, ability: 1 }], 1);
        expect(areasAt(2)).toHaveLength(2);
        builder.record([{ type: 'cancel', source: 7, ability: 1 }], 3);
        expect(areasAt(4)).toEqual([]);
    });
});

describe('effects', () => {
    const theme = { hot: 1, main: 2, deep: 3 };
    const skill = (vfx: SkillVfx): SkillDef => ({
        theme,
        vfx,
        windup: 1,
        recovery: 1,
        moveFactor: 1,
        area: { range: 3, arc: 1 },
        execute() {},
    });
    const withSkills: Content = {
        ...content,
        skills: {
            bounce: skill({ flight: 'orb', explosion: 'fire' }),
            drain: skill({ link: 'leech', explosion: 'void' }),
            shown: skill({ windup: 'area' }),
            hidden: skill({}),
        },
    };
    const throwFrom = { x: 1, y: 1 };

    it('fly from the thrower to each landing in turn', () => {
        const builder = createViewBuilder(withSkills);
        const world = createWorld();
        const hero = { ...spawnActor(world, content, 'hero', throwFrom), id: 7 };
        const landings = [
            { x: 5, y: 1 },
            { x: 8, y: 1 },
        ] as const;
        const orbAt = (time: number) =>
            builder.view([hero], origin, time).effects.find(({ style }) => style === 'orb');

        builder.record(
            [{ ...telegraph, skill: 'bounce', from: throwFrom, position: landings[0] }],
            0,
        );
        expect(orbAt(15)).toMatchObject({
            origin: throwFrom,
            position: landings[0],
            progress: 0.25,
        });
        builder.record(
            [{ ...telegraph, skill: 'bounce', from: landings[0], position: landings[1] }],
            60,
        );
        expect(orbAt(90)).toMatchObject({
            origin: landings[0],
            position: landings[1],
            progress: 0.5,
        });
        builder.record([{ type: 'cancel', source: 7, ability: 1 }], 91);
        // Called off on its way, so it ends there.
        expect(orbAt(92)).toMatchObject({ flights: [{ ended: { part: 0.5 } }] });
        expect(orbAt(92 + END_SECONDS * 60)).toBeUndefined();
    });

    it('keep several throws of one player apart', () => {
        const builder = createViewBuilder(withSkills);
        const hero = { ...spawnActor(createWorld(), content, 'hero', throwFrom), id: 7 };
        const fly = (ability: number, from: Vec2, position: Vec2): SimEvent => ({
            ...telegraph,
            skill: 'bounce',
            ability,
            from,
            position,
        });
        const flights = (time: number) =>
            builder
                .view([hero], origin, time)
                .effects.filter((effect) => effect.style === 'orb' && isStillFlying(effect))
                .map(({ origin: from, position }) => [from, position]);

        builder.record([fly(1, throwFrom, { x: 5, y: 0 })], 0);
        const second = { x: 2, y: 2 };
        builder.record([fly(2, second, { x: 0, y: 5 })], 30);
        expect(flights(31)).toEqual([
            [throwFrom, { x: 5, y: 0 }],
            [second, { x: 0, y: 5 }],
        ]);
        // Each bounces on from its own landing, not from the latest one.
        builder.record([fly(1, { x: 5, y: 0 }, { x: 8, y: 0 })], 60);
        builder.record([fly(2, { x: 0, y: 5 }, { x: 0, y: 8 })], 90);
        expect(flights(91)).toEqual([
            [
                { x: 5, y: 0 },
                { x: 8, y: 0 },
            ],
            [
                { x: 0, y: 5 },
                { x: 0, y: 8 },
            ],
        ]);
    });

    it('connect a followed target to whoever marked it, wherever both go', () => {
        const builder = createViewBuilder(withSkills);
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const target = spawnActor(world, content, 'dummy', { x: 3, y: 0 });
        builder.record([{ ...telegraph, skill: 'drain', source: hero.id, follow: target.id }], 0);
        for (const x of [1, 2]) {
            hero.position = { x, y: 0 };
            target.position = { x: 4, y: x };
            expect(builder.view([hero, target], origin, x * 10).effects).toMatchObject([
                { style: 'leech', origin: hero.position, position: target.position },
            ]);
        }
    });

    it('outline a wind-up only for skills that ask for it', () => {
        const builder = createViewBuilder(withSkills);
        const hero = spawnActor(createWorld(), content, 'hero', origin);
        const outlines = (name: string) => {
            hero.action = { skill: name, elapsed: 30, executed: false, aim: origin };
            return builder.view([hero], origin, 0).areas.map(({ radius }) => radius);
        };
        expect(outlines('shown')).toEqual([3, 1.5]);
        expect(outlines('hidden')).toEqual([]);
    });

    it('use the vfx of the skill that exploded, and end by themselves', () => {
        const builder = createViewBuilder(withSkills);
        const explosion = { type: 'explosion', source: 7, kind: 'hero', radius: 2 } as const;
        builder.record([{ ...explosion, position: origin, skill: 'drain' }], 0);
        const [effect] = builder.view([], origin, 1).effects;
        expect(effect).toMatchObject({ style: 'void', theme, radius: 2 });
        expect(builder.view([], origin, 2).effects[0]?.id).toBe(effect?.id);
        expect(builder.view([], origin, 300).effects).toEqual([]);
    });

    it('take the theme from the part of a skill that went off, or else from the skill', () => {
        const other = { hot: 4, main: 5, deep: 6 };
        const card = skill({ explosion: 'fire', variants: { moon: { theme: other } } });
        const builder = createViewBuilder({ ...content, skills: { card } });
        const explosion = { type: 'explosion', source: 7, kind: 'hero', radius: 2 } as const;
        const shared = { ...explosion, position: origin, skill: 'card' };
        builder.record([shared, { ...shared, variant: 'moon' }], 0);
        expect(builder.view([], origin, 1).effects).toMatchObject([
            { style: 'fire', theme },
            { style: 'fire', theme: other },
        ]);
    });

    it('show who was hit, even if that killed them', () => {
        const builder = createViewBuilder(withSkills);
        const world = createWorld();
        const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
        const target = spawnActor(world, content, 'dummy', { x: 0, y: 2 });
        builder.view([hero, target], origin, 0);
        builder.record(
            [
                {
                    type: 'hit',
                    source: hero.id,
                    target: target.id,
                    amount: 1,
                    damageType: 'physical',
                },
                { type: 'death', actor: target.id, kind: 'dummy', position: target.position },
            ],
            1,
        );
        expect(builder.view([hero], origin, 2).effects).toMatchObject([
            { style: 'impact', position: target.position, facing: Math.PI / 2 },
            { style: 'death', position: target.position, facing: Math.PI / 2 },
        ]);
    });
});

it('damage numbers show critical hits and what we take, and then go away', () => {
    const builder = createViewBuilder(content);
    const world = createWorld();
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const friend = spawnActor(world, content, 'hero', { x: 1, y: 0 });
    const target = spawnActor(world, content, 'dummy', { x: 0, y: 2 });
    builder.view([hero, friend, target], origin, 0);
    const hit = (source: Actor, victim: Actor, amount: number, critical = false): SimEvent => ({
        type: 'hit',
        source: source.id,
        target: victim.id,
        amount,
        damageType: 'physical',
        ...(critical && { critical }),
    });
    const hits = [
        hit(hero, target, 12),
        hit(hero, target, 18, true),
        hit(friend, target, 9, true),
        hit(target, hero, 5),
        hit(target, friend, 5),
    ];
    builder.record(hits, 10, hero.id);
    // It stays where the hit was.
    target.position = { x: 9, y: 9 };
    expect(builder.damageNumbers(22)).toMatchObject([
        { kind: 'own', amount: 18, lane: 0, position: { x: 0, y: 2 }, progress: 0.25 },
        { kind: 'friend', amount: 9, lane: 1, position: { x: 0, y: 2 } },
        { kind: 'taken', amount: 5, lane: 0, position: { x: 0, y: 0 } },
    ]);
    expect(builder.damageNumbers(100)).toEqual([]);
});

it('numbers show what was healed only to those it is about, and nothing that did nothing', () => {
    const builder = createViewBuilder(content);
    const world = createWorld();
    const [hero, friend, other] = [0, 1, 2].map((x) =>
        spawnActor(world, content, 'hero', { x, y: 0 }),
    );
    if (!hero || !friend || !other) throw new Error('Somebody is missing');
    const target = spawnActor(world, content, 'dummy', { x: 0, y: 2 });
    builder.view([hero, friend, other, target], origin, 0);
    const heal = (source: Actor, healed: Actor, amount: number): SimEvent => ({
        ...{ type: 'heal', source: source.id, target: healed.id, amount, damageType: 'life' },
    });
    const empty: SimEvent = {
        ...{ type: 'hit', source: hero.id, target: target.id, amount: 0 },
        ...{ damageType: 'physical', critical: true },
    };
    const all = [
        heal(hero, friend, 4),
        heal(friend, hero, 0.2),
        heal(friend, other, 9),
        heal(hero, other, 0),
        empty,
    ];
    builder.record(all, 10, hero.id);
    expect(builder.damageNumbers(12)).toMatchObject([
        { kind: 'healed', text: '+4', position: { x: 1, y: 0 } },
        { kind: 'healed', text: '+1', position: { x: 0, y: 0 } },
    ]);
});

describe('someone thrown into the air', () => {
    const flying: Content = {
        ...content,
        buffs: {
            airborne: { seconds: 1.5, stuns: true, builtUpBy: 'building', vfx: { lifts: true } },
            building: { seconds: 8, maxStacks: 100, vfx: { jolts: true } },
        },
    };
    const buff = (stacks: number) => ({ stacks, ticksLeft: 9, source: 1 });

    it('goes as high every time, also if it built up in between', () => {
        const builder = createViewBuilder(flying);
        const dummy = spawnActor(createWorld(), flying, 'dummy', { x: 3, y: 4 });
        let time = 0;
        /** The highest that they get within so many ticks. */
        const watch = (ticks: number, buffs: Actor['buffs']) => {
            let most = 0;
            for (const end = time + ticks; time < end; time++) {
                const { actors } = builder.view([{ ...dummy, buffs }], origin, time);
                most = Math.max(most, actors[0]?.lift ?? 0);
            }
            return most;
        };
        const first = watch(90, { airborne: buff(1) });
        expect(first).toBeGreaterThan(2);
        for (const ticks of [3, 60, 200]) {
            watch(ticks, { building: buff(80) });
            expect(watch(90, { airborne: buff(1) })).toBeCloseTo(first, 1);
        }
        expect(watch(90, {})).toBeLessThan(0.1);
    });

    // As the clock is put right by the server's: a little all the time, and far after the server has stood still.
    it.each([
        ['stands still', [0, 0, 0, 0]],
        ['goes back a little, again and again', [-3, 2, -3, 2, -3, 2, -3, 2]],
        ['goes back far', [-60]],
        ['goes back far, twice', [-60, 5, -60]],
    ])('never goes up while they come down, also if time %s', (_, steps) => {
        const builder = createViewBuilder(flying);
        const dummy = spawnActor(createWorld(), flying, 'dummy', { x: 3, y: 4 });
        let time = 1000;
        const lift = (ticks: number, buffs: Actor['buffs']) => {
            time += ticks;
            return builder.view([{ ...dummy, buffs }], origin, time).actors[0]?.lift ?? 0;
        };
        for (let tick = 0; tick < 45; tick++) lift(1, { airborne: buff(1) });
        // Something ends it early, at the top.
        let height = lift(1, {});
        expect(height).toBeGreaterThan(1.5);
        for (const step of [...steps, ...Array.from({ length: 30 }, () => 1)]) {
            const next = lift(step, {});
            expect(next).toBeLessThanOrEqual(height);
            height = next;
        }
        expect(height).toBe(0);
    });

    it('is never below the ground, also if time goes back to before they were thrown', () => {
        const builder = createViewBuilder(flying);
        const dummy = spawnActor(createWorld(), flying, 'dummy', { x: 3, y: 4 });
        const lift = (time: number, buffs: Actor['buffs']) =>
            builder.view([{ ...dummy, buffs }], origin, time).actors[0]?.lift ?? 0;
        lift(1000, { airborne: buff(1) });
        expect(lift(960, { airborne: buff(1) })).toBe(0);
        expect(lift(961, { building: buff(80) })).toBeGreaterThan(0);
    });
});

/** Whether something in it is still on its way. Always true for effects in which nothing flies. */
const isStillFlying = ({ flights }: EffectView) => !flights?.every(({ ended }) => ended);

describe('hits and shots', () => {
    const skill = (vfx: SkillVfx): SkillDef => ({
        ...{ vfx, windup: 0, recovery: 0.5, moveFactor: 1, area: { range: 10, arc: 0.1 } },
        execute() {},
    });
    const skills = {
        poke: skill({ cast: 'thrust' }),
        bash: skill({ cast: 'slash', castEdge: 0.7, impact: 'blow' }),
        volley: skill({ cast: 'thorn', castLands: true }),
        pierce: { ...skill({ cast: 'thrust' }), area: { range: 3, width: 1, widens: 1 } },
    };
    const createFight = () => {
        const world = createWorld();
        const [hero, dummy] = [
            spawnActor(world, content, 'hero', origin),
            spawnActor(world, content, 'dummy', { x: 2, y: 0 }),
        ];
        const builder = createViewBuilder({ ...content, skills });
        const look = (time: number) => builder.view(world.actors, origin, time).effects;
        look(0);
        const hit = {
            source: hero.id,
            target: dummy.id,
            amount: 1,
            damageType: 'physical',
        } as const;
        return { hero, builder, look, hit };
    };

    it('flash on whoever is hit if the skill says so, but not for what strikes by itself', () => {
        const styleOf = (name: keyof typeof skills, cause?: 'strike') => {
            const { hero, builder, look, hit } = createFight();
            hero.action = { skill: name, elapsed: 1, executed: true, aim: { x: 1, y: 0 } };
            builder.record([{ type: 'hit', ...hit, ...(cause && { cause }) }], 0);
            return look(1).map(({ style }) => style);
        };
        expect(styleOf('poke')).toEqual(['impact']);
        expect(styleOf('bash')).toEqual(['blow']);
        expect(styleOf('bash', 'strike')).toEqual(['impact']);
    });

    it('show each shot of a fan, and end only the one that hits', () => {
        const { hero, builder, look, hit } = createFight();
        const { id: actor, kind, position } = hero;
        const fan = { shots: 3, arc: 1 };
        builder.record(
            [{ type: 'skill', actor, kind, skill: 'volley', position, facing: 0, fan }],
            0,
        );
        expect(look(1).map(({ facing }) => facing)).toEqual([-0.5, 0, 0.5]);
        // As far as the dummy, where all three are still close to it.
        builder.record([{ type: 'hit', ...hit }], 4);
        const left = look(5).filter((one) => one.style === 'thorn' && isStillFlying(one));
        expect(left.map(({ facing }) => facing)).toEqual([-0.5, 0.5]);
    });

    it('end a shot at whoever it hit, also if it is long past them once we hear of it', () => {
        const countAfter = (cause?: 'strike') => {
            const { hero, builder, look, hit } = createFight();
            const { id: actor, kind, position } = hero;
            const used = { actor, kind, skill: 'volley', position, facing: 0 } as const;
            builder.record([{ type: 'skill', ...used }], 0);
            const late = 15;
            look(late);
            builder.record([{ type: 'hit', ...hit, ...(cause && { cause }) }], late);
            return look(late).filter((one) => one.style === 'thorn' && isStillFlying(one)).length;
        };
        expect(countAfter()).toBe(0);
        expect(countAfter('strike')).toBe(1);
    });

    it('are as wide and as long as the lane that was hit, and go to whoever is in it', () => {
        const { hero, builder, look } = createFight();
        const { id: actor, kind, position } = hero;
        const used = { actor, kind, skill: 'pierce', position, reach: 2, wide: 1.5 } as const;
        builder.record([{ type: 'skill', ...used, facing: 0 }], 0);
        const [ahead] = look(1);
        expect(ahead).toMatchObject({ style: 'thrust', radius: 6, width: 1.5, aim: { away: 2 } });
        builder.record([{ type: 'skill', ...used, facing: Math.PI / 2 }], 1);
        expect(look(2).at(-1)).not.toHaveProperty('aim');
    });

    it('show where a slash is at its strongest', () => {
        const { hero, builder, look } = createFight();
        const { id: actor, kind, position } = hero;
        builder.record([{ type: 'skill', actor, kind, skill: 'bash', position, facing: 0 }], 0);
        expect(look(1)).toMatchObject([{ style: 'slash', edge: 0.7 }]);
    });
});

describe('what flies into a wall', () => {
    const skill = (vfx: SkillVfx): SkillDef => ({
        ...{ vfx, windup: 0, recovery: 0.5, moveFactor: 1, area: { range: 10, arc: 1 } },
        execute() {},
    });
    const skills = {
        volley: skill({ cast: 'thorn', castLands: true }),
        bolt: skill({ cast: 'shot', castLands: true }),
        spear: skill({ cast: 'spear' }),
        needle: skill({ cast: 'needle' }),
        quills: skill({ cast: 'quills' }),
        chop: skill({ cast: 'slash' }),
        scatter: skill({ cast: 'pellets', castLands: true }),
    };
    /** With a wall at x = 4. `look` tells what is there at a part of the time of that effect. */
    const shoot = (name: keyof typeof skills, style: SharedStyle, facing = 0, fan?: Fan) => {
        const builder = createViewBuilder({ ...content, skills }, (from, to) =>
            to.x <= 4 ? to : { x: 4, y: from.y + ((to.y - from.y) * 4) / to.x },
        );
        const hero = spawnActor(createWorld(), content, 'hero', origin);
        const { id: actor, kind, position } = hero;
        const used = { actor, kind, skill: name, position, facing, ...(fan && { fan }) };
        builder.view([hero], origin, 0);
        builder.record([{ type: 'skill', ...used }], 0);
        const look = (part: number) =>
            builder.view([hero], origin, part * EFFECT_SECONDS[style] * 60).effects;
        return look;
    };

    it('ends there at once, with sparks that come back from it', () => {
        for (const [name, style, reached] of [
            ['volley', 'thorn', 0.4],
            ['bolt', 'shot', 0.4],
            ['spear', 'spear', 0.32],
        ] as const) {
            const look = shoot(name, style);
            expect(look(reached - 0.02).map((one) => one.style)).toEqual([style]);
            expect(look(reached + 0.02)).toMatchObject([
                { style, flights: [{ part: 0.4, ended: { part: 0.4 } }] },
                { style: 'impact', position: { x: 4, y: 0 }, facing: Math.PI },
            ]);
            expect(look(1.5).filter((one) => one.style === style && isStillFlying(one))).toEqual(
                [],
            );
        }
    });

    it('flies on where there is none, as the rest of a fan does', () => {
        expect(shoot('volley', 'thorn', Math.PI)(0.9)).toMatchObject([{ style: 'thorn' }]);
        const look = shoot('volley', 'thorn', Math.PI / 2, { shots: 2, arc: Math.PI });
        expect(
            look(0.5)
                .filter(isStillFlying)
                .map(({ style, facing }) => [style, facing]),
        ).toEqual([
            ['thorn', Math.PI],
            ['impact', Math.PI],
        ]);
    });

    it('ends as many of a fan as a hit stands for, the straightest first', () => {
        const world = createWorld();
        const [hero, target] = [0, 2].map((x) =>
            spawnActor(world, content, 'dummy', { x, y: 0 }),
        ) as [Actor, Actor];
        const pellets = skill({ cast: 'pellets', castLands: true });
        const builder = createViewBuilder({ ...content, skills: { pellets } });
        const look = (time: number) => builder.view(world.actors, origin, time).effects;
        look(0);
        const { id: actor, kind, position } = hero;
        const fan = { shots: 6, arc: 0.6 };
        const used = { actor, kind, skill: 'pellets', position, facing: 0, fan };
        builder.record([{ type: 'skill', ...used }], 0);
        const countFlying = (time: number) =>
            look(time).filter((one) => one.style === 'pellets' && isStillFlying(one)).length;
        expect(countFlying(1)).toBe(6);
        const time = EFFECT_SECONDS.pellets * 60 * 0.3;
        const hit = { source: hero.id, target: target.id, amount: 4 };
        const landed = { ...hit, damageType: 'physical', shots: 4 } as const;
        builder.record([{ type: 'hit', ...landed }], time);
        const ended = look(time).filter((one) => one.style === 'pellets' && !isStillFlying(one));
        expect(countFlying(time)).toBe(2);
        for (const { facing } of ended) expect(Math.abs(facing)).toBeLessThan(0.2);
    });

    it.each([
        ['light', undefined],
        ['heavy', true],
    ] as const)(
        'leaves the weapon in one blast of a %s attack, however many pellets',
        (attack, isHeavy) => {
            const pellets = { ...skill({ cast: 'pellets', castLands: true }), attack };
            const builder = createViewBuilder({ ...content, skills: { pellets } });
            const hero = spawnActor(createWorld(), content, 'dummy', origin);
            const look = (time: number) => builder.view([hero], origin, time).effects;
            look(0);
            const { id: actor, kind, position } = hero;
            const fan = { shots: 12, arc: 0.8 };
            const used = { actor, kind, skill: 'pellets', position, facing: 0, fan };
            builder.record([{ type: 'skill', ...used }], 0);
            const muzzles = look(1).filter(({ style }) => style === 'muzzle');
            expect(muzzles).toHaveLength(1);
            expect(muzzles[0]).toMatchObject({ user: actor, facing: 0, arc: 0.8 });
            expect(muzzles[0]?.isHeavy).toBe(isHeavy);
        },
    );

    it('shows each pellet where it hits, at a body and at a wall, and one shot as a whole hit', () => {
        const world = createWorld();
        const [hero, target] = [0, 2].map((x) =>
            spawnActor(world, content, 'dummy', { x, y: 0 }),
        ) as [Actor, Actor];
        const { id: actor, kind, position } = hero;
        const hitWith = (cast: 'pellets' | 'shot', shots: number) => {
            const used = skill({ cast, castLands: true });
            const builder = createViewBuilder({ ...content, skills: { used } });
            const look = (time: number) => builder.view(world.actors, origin, time).effects;
            look(0);
            const event = { actor, kind, skill: 'used', position, facing: 0 };
            builder.record([{ type: 'skill', ...event, fan: { shots: 6, arc: 0.6 } }], 0);
            const time = EFFECT_SECONDS.pellets * 60 * 0.3;
            look(time);
            const hit = { source: hero.id, target: target.id, amount: 4 };
            const landed = { ...hit, damageType: 'physical', ...(shots > 1 && { shots }) } as const;
            builder.record([{ type: 'hit', ...landed }], time);
            return look(time).filter(({ style }) => style === 'impact');
        };
        expect(hitWith('pellets', 4)).toMatchObject([{ pellets: 4 }]);
        expect(hitWith('pellets', 1)).toMatchObject([{ pellets: 1 }]);
        expect(hitWith('shot', 1)[0]).not.toHaveProperty('pellets');
        const [spark] = shoot('scatter', 'pellets')(0.45).filter(({ style }) => style === 'impact');
        expect(spark).toMatchObject({ pellets: 1, position: { x: 4, y: 0 } });
    });

    it('ends each of those that fly side by side in one effect by itself', () => {
        const quills = shoot('quills', 'quills', 0)(0.45).find(({ style }) => style === 'quills');
        expect(quills?.flights).toHaveLength(QUILL_SPINES);
        // Straight ahead the wall is closer than for those at the side.
        expect(quills?.flights?.[2]?.ended?.part).toBeCloseTo(0.4);
        expect(quills?.flights?.[0]).toMatchObject({ part: expect.closeTo(0.45) as number });
        expect(quills?.flights?.[0]?.ended).toBeUndefined();
    });

    it('goes where its user faces as it sets off, if one comes after another', () => {
        const row = skill({ cast: 'quillShot' });
        const builder = createViewBuilder({ ...content, skills: { row } }, (from, to) =>
            to.y <= 3 ? to : { x: from.x + ((to.x - from.x) * 3) / to.y, y: 3 },
        );
        const hero = spawnActor(createWorld(), content, 'hero', origin);
        const { id: actor, kind, position } = hero;
        const { starts, takes } = EFFECT_FLIGHTS.quillShot;
        const at = (part: number) => part * EFFECT_SECONDS.quillShot * 60;
        const action = { skill: 'row', elapsed: 1, executed: true, aim: origin };
        const look = (part: number, facing: number) =>
            builder.view([{ ...hero, facing, action }], origin, at(part)).effects;
        look(0, 0);
        builder.record([{ type: 'skill', actor, kind, skill: 'row', position, facing: 0 }], 0);
        const [, second = 0, third = 0] = starts;
        const listHeadings = (effects: readonly EffectView[]) =>
            effects.find(({ style }) => style === 'quillShot')?.flights?.map((one) => one.heading);
        expect(listHeadings(look(second - 0.01, 0.4))).toEqual([0]);
        expect(listHeadings(look(second + 0.001, 0.5))).toEqual([0, 0.5]);
        // Those that are on their way stay on it.
        expect(listHeadings(look(third + 0.001, Math.PI / 2))).toEqual([0, 0.5, Math.PI / 2]);
        // Only the third goes at the wall, which is 3 of 10 away.
        const [first, , last] =
            look(third + takes * 0.32, 0).find(({ style }) => style === 'quillShot')?.flights ?? [];
        expect(first?.ended?.how).not.toBe('landed');
        expect(last).toMatchObject({
            ended: { how: 'landed', part: expect.closeTo(0.3) as number },
        });
        expect(look(third + takes * 0.33, 0)).toContainEqual(
            expect.objectContaining({
                style: 'impact',
                facing: expect.closeTo(1.5 * Math.PI) as number,
            }),
        );
    });

    it('comes no more once its user is stopped, or dead', () => {
        const [, second = 0, third = 0] = EFFECT_FLIGHTS.quillShot.starts;
        for (const isDead of [false, true]) {
            const row = skill({ cast: 'quillShot' });
            const builder = createViewBuilder({ ...content, skills: { row } });
            const hero = spawnActor(createWorld(), content, 'hero', origin);
            const { id: actor, kind, position } = hero;
            const action = { skill: 'row', elapsed: 1, executed: true, aim: origin };
            const count = (part: number, there: readonly Actor[]) =>
                builder
                    .view(there, origin, part * EFFECT_SECONDS.quillShot * 60)
                    .effects.find(({ style }) => style === 'quillShot')?.flights?.length;
            count(0, [{ ...hero, action }]);
            builder.record([{ type: 'skill', actor, kind, skill: 'row', position, facing: 0 }], 0);
            expect(count(second + 0.01, [{ ...hero, action }])).toBe(2);
            const after = isDead ? [] : [{ ...hero, action: null }];
            expect(count(third + 0.01, after)).toBe(2);
            expect(count(third + 0.05, [{ ...hero, action }])).toBe(2);
        }
    });

    it('is hit by what ends at it, and not reached by what is spent before', () => {
        const getFlight = (facing: number, part: number) =>
            shoot('volley', 'thorn', facing)(part).find(({ style }) => style === 'thorn')
                ?.flights?.[0];
        expect(getFlight(0, 0.6)).toMatchObject({ part: 0.4, ended: { how: 'landed' } });
        expect(getFlight(Math.PI, 1.3)).toMatchObject({ ended: { how: 'spent', part: 1 } });
    });

    it('gets shorter if it is all the way there at once', () => {
        const [spark, needle] = [...shoot('needle', 'needle')(0.1)].sort(
            (a, b) => a.radius - b.radius,
        );
        expect(needle).toMatchObject({ style: 'needle', radius: 4 });
        expect(spark).toMatchObject({ style: 'impact', position: { x: 4, y: 0 } });
    });

    it('is nothing that is swung', () => {
        expect(shoot('chop', 'slash')(0.5)).toMatchObject([{ style: 'slash', radius: 10 }]);
    });
});

describe('the end of what flies', () => {
    const skill = (vfx: SkillVfx): SkillDef => ({
        ...{ vfx, windup: 0, recovery: 0.5, moveFactor: 1, area: { range: 10, arc: 0.5 } },
        execute() {},
    });
    const shot = skill({ cast: 'shot', castLands: true });
    const getEnd = (effects: readonly EffectView[], style: EffectStyle) =>
        effects.find((one) => one.style === style)?.flights?.at(-1)?.ended;

    const flying = (Object.keys(EFFECT_FLIGHTS) as EffectStyle[]).filter(isFlyingStyle);

    it.each(flying)('comes softly for %s, and then it is gone', (style) => {
        const isThrown = EFFECT_FLIGHTS[style] === 'thrown';
        const vfx = (isThrown ? { flight: style } : { cast: style }) as SkillVfx;
        const builder = createViewBuilder({ ...content, skills: { used: skill(vfx) } });
        const hero = spawnActor(createWorld(), content, 'hero', origin);
        const look = (time: number) => builder.view([hero], origin, time).effects;
        look(0);
        const { id: actor, kind, position } = hero;
        // What comes one after another only goes on while they are at it.
        hero.action = { skill: 'used', elapsed: 1, executed: true, aim: origin };
        builder.record(
            isThrown
                ? [
                      {
                          ...telegraph,
                          source: actor,
                          skill: 'used',
                          from: origin,
                          position: { x: 5, y: 0 },
                      },
                  ]
                : [{ type: 'skill', actor, kind, skill: 'used', position, facing: 0 }],
            0,
        );
        const takes = isThrown ? 1 : EFFECT_SECONDS[style];
        look(takes * 60 * 0.5);
        const over = Math.ceil(takes * 60) + 1;
        expect(getEnd(look(over), style)).toMatchObject({ part: 1 });
        expect(getEnd(look(over + 30), style)?.seconds).toBeGreaterThanOrEqual(0.5);
        expect(look(over + END_SECONDS * 60)).toEqual([]);
    });

    it('has gone out at the end of its range, and hits until then', () => {
        const { look } = shoot();
        const getFlight = (part: number) =>
            look(FLIGHT * part).find(({ style }) => style === 'shot')?.flights?.[0];
        expect(getFlight(0.7)?.ended).toBeUndefined();
        const dying = getFlight(0.9);
        expect(dying?.part).toBeCloseTo(0.9);
        expect(dying?.ended?.how).toBe('spent');
        const over = getFlight(1.05);
        expect(over?.part).toBe(1);
        expect(over?.ended?.seconds).toBeGreaterThanOrEqual(SPENT_SECONDS);

        const again = shoot();
        again.look(FLIGHT * 0.9);
        again.reach(again.far, FLIGHT * 0.9);
        expect(getEnd(again.look(FLIGHT * 0.9), 'shot')?.how).toBe('landed');
    });

    const shoot = () => {
        const world = createWorld();
        const [hero, near, far] = [0, 2, 4].map((x) =>
            spawnActor(world, content, 'dummy', { x, y: 0 }),
        ) as [Actor, Actor, Actor];
        const builder = createViewBuilder({ ...content, skills: { shot } });
        const look = (time: number) => builder.view(world.actors, origin, time).effects;
        look(0);
        const used = {
            actor: hero.id,
            kind: hero.kind,
            skill: 'shot',
            position: origin,
            facing: 0,
        };
        builder.record([{ type: 'skill', ...used }], 0);
        const reach = (target: Actor, time: number, type: 'hit' | 'heal' = 'hit') =>
            builder.record(
                [{ type, source: hero.id, target: target.id, amount: 1, damageType: 'physical' }],
                time,
            );
        return { look, reach, near, far };
    };
    const FLIGHT = EFFECT_SECONDS.shot * 60;

    /** Two metres of ten away, less most of their radius of half a metre. */
    const SURFACE = 0.16;

    it.each(['hit', 'heal'] as const)('is where they are whom it reached with a %s', (type) => {
        const { look, reach, near } = shoot();
        // It is seen further on by the time that we hear of it, and draws back from there.
        look(FLIGHT * 0.5);
        reach(near, FLIGHT * 0.5, type);
        const one = look(FLIGHT * 0.5).find(({ style }) => style === 'shot');
        expect(one?.flights).toEqual([
            {
                ...{ index: 0, heading: 0, part: expect.closeTo(0.5) as number },
                ended: { seconds: 0, how: 'landed', part: expect.closeTo(SURFACE) as number },
            },
        ]);
    });

    it('waits until it is there, if we hear of the hit before', () => {
        const { look, reach, near, far } = shoot();
        reach(near, FLIGHT * 0.1);
        expect(getEnd(look(FLIGHT * 0.15), 'shot')).toBeUndefined();
        // It is spoken for by then.
        reach(far, FLIGHT * 0.15);
        expect(getEnd(look(FLIGHT * 0.25), 'shot')?.part).toBeCloseTo(SURFACE);
    });

    it('comes once, whoever else is hit afterwards', () => {
        const { look, reach, near, far } = shoot();
        reach(near, FLIGHT * 0.3);
        look(FLIGHT * 0.3);
        reach(far, FLIGHT * 0.45);
        expect(getEnd(look(FLIGHT * 0.45), 'shot')?.part).toBeCloseTo(SURFACE);
    });
});

describe('whom an attack is meant for', () => {
    const setUp = (vfx: SkillVfx, range = 3) => {
        const world = createWorld();
        const used: SkillDef = {
            ...{ vfx, windup: 0.3, recovery: 0.5, moveFactor: 1, area: { range, arc: 1 } },
            execute() {},
        };
        const [hero, near, far, behind] = [0, 2, 2.6, -1].map((x) =>
            spawnActor(world, content, x === 0 ? 'hero' : 'dummy', { x, y: 0 }),
        ) as [Actor, Actor, Actor, Actor];
        hero.facing = 0;
        hero.action = { skill: 'used', elapsed: 1, executed: false, aim: { x: 5, y: 0 } };
        const builder = createViewBuilder({ ...content, skills: { used } });
        const look = (time: number) => builder.view(world.actors, origin, time);
        look(0);
        return { builder, look, hero, near, far, behind };
    };

    it('is the first enemy in its way, for the pose and for what it shows', () => {
        const { builder, look, hero, near } = setUp({ cast: 'slash', pose: 'slash' });
        expect(look(1).actors.find(({ id }) => id === hero.id)?.pose?.aimsAt).toBe(near.id);
        const { id: actor, kind, position } = hero;
        builder.record([{ type: 'skill', actor, kind, skill: 'used', position, facing: 0 }], 1);
        const slash = look(1).effects.find(({ style }) => style === 'slash');
        expect(slash?.aim).toEqual({ at: near.id, away: 2 });
    });

    it('is nobody for what comes down on the ground, or where nobody is', () => {
        const slam = setUp({ explosion: 'slam', pose: 'overhead' });
        expect(slam.look(1).actors[0]?.pose).not.toHaveProperty('aimsAt');
        const short = setUp({ cast: 'slash', pose: 'slash' }, 1);
        expect(short.look(1).actors[0]?.pose).not.toHaveProperty('aimsAt');
    });

    it('is told by a hit, with who did it', () => {
        const { builder, look, hero, near } = setUp({ cast: 'slash' });
        const from = { source: hero.id, target: near.id, damageType: 'physical' as const };
        builder.record([{ type: 'hit', ...from, amount: 1 }], 1);
        const impact = look(1).effects.find(({ style }) => style === 'impact');
        expect(impact).toMatchObject({ struck: near.id, user: hero.id });
    });

    it('has the blade drag as it meets a body, and only then, and tells heavy attacks from light ones', () => {
        // Without what is on trial, which has tests of its own.
        tuning.set('hits.weight', 0);
        const strike = (range: number, attack: 'light' | 'heavy') => {
            const world = createWorld();
            const used: SkillDef = {
                ...{ vfx: { cast: 'slash', pose: 'slash' }, windup: 0.3, recovery: 0.5 },
                ...{ moveFactor: 1, area: { range, arc: 1 }, attack },
                execute() {},
            };
            const hero = spawnActor(world, content, 'hero', origin);
            const near = spawnActor(world, content, 'dummy', { x: 2, y: 0 });
            hero.facing = 0;
            hero.action = { skill: 'used', elapsed: 19, executed: true, aim: { x: 5, y: 0 } };
            const builder = createViewBuilder({ ...content, skills: { used } });
            builder.view(world.actors, origin, 0);
            const from = { source: hero.id, target: near.id, damageType: 'physical' as const };
            // As the event says, whatever they do by then.
            builder.record([{ type: 'hit', ...from, amount: 1, attack }], 0);
            hero.action = { ...hero.action, elapsed: 21 };
            const { actors, effects } = builder.view(world.actors, origin, 2);
            return {
                progress: actors.find(({ id }) => id === hero.id)?.pose?.progress ?? 0,
                recoil: actors.find(({ id }) => id === near.id)?.recoil,
                impact: effects.find(({ style }) => style === 'impact'),
            };
        };
        const [light, heavy, missed] = [strike(3, 'light'), strike(3, 'heavy'), strike(1, 'heavy')];
        expect(missed.progress).toBeGreaterThan(0.05);
        expect(heavy.progress).toBeLessThan(missed.progress / 2);
        expect(heavy.impact?.isHeavy).toBe(true);
        expect(light.impact?.isHeavy).toBeUndefined();
        expect(heavy.recoil?.give.x).toBeGreaterThan(light.recoil?.give.x ?? 0);
        expect(light.recoil?.give.x).toBeGreaterThan(0);
    });
});
