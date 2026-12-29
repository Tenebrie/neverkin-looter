import { afterEach, describe, expect, it } from 'vitest';
import type { Content, DamageTypeDef, SkillDef } from '../../sim/content.ts';
import type { ItemDef } from '../../sim/items.ts';
import type { DamageMix } from '../../sim/stats.ts';
import type { SkillVfx } from '../../sim/vfx.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { shownElement } from '../shownElement.ts';
import { getFanDress, getSkillVfx } from './skillVfx.ts';
import { createViewBuilder } from './viewBuilder.ts';

const color = (main: number) => ({ hot: main, main, deep: main });
const [own, words, wine, fire, nature, card] = [1, 2, 3, 4, 5, 6].map(color) as [
    ...[Theme, Theme, Theme, Theme, Theme, Theme],
];
type Theme = ReturnType<typeof color>;
/** `own` is nearly black, so half of the way to this is about half of it. */
const moon = color(0x404080);

const types: Partial<Record<string, DamageTypeDef>> = {
    physical: { name: 'Physical', theme: words, vfx: { look: 'physical', theme: wine } },
    fire: { name: 'Fire', theme: fire, vfx: { look: 'fire' } },
    nature: { name: 'Nature', theme: nature },
    astral: { name: 'Astral', theme: moon, vfx: { look: 'astral' } },
};
const skill = (vfx: SkillVfx, rest: Partial<SkillDef> = {}): SkillDef => ({
    ...{ theme: own, vfx, windup: 0, recovery: 0.5, moveFactor: 1, area: { range: 10, arc: 1 } },
    values: { damage: 1 },
    scales: { damage: 'attack' },
    execute() {},
    ...rest,
});
const body = {
    ...{ radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 10, skills: [] },
    body: {
        size: { width: 4, height: 4 },
        slots: [
            {
                ...{ name: 'hands', label: 'Hands', takes: 'hands' as const },
                ...{ at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
            },
        ],
    },
};
const gloves = (mix: DamageMix): ItemDef => ({
    ...{ name: 'Gloves', icon: '', wornOn: 'hands', shape: ['#'], types: mix },
});
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {
        hero: { ...body, team: 'players' },
        beast: { ...body, team: 'monsters', types: { physical: 1 } },
        imp: { ...body, team: 'monsters', types: { fire: 1 } },
    },
    skills: {
        volley: skill({ cast: 'thorn', castLands: true }),
        lash: skill({ cast: 'thorn', isCloth: true }),
        cards: skill({ cast: 'thrownCard', castFan: [card, card] }),
        typed: skill({ cast: 'shot' }, { damageType: 'fire' }),
        burst: skill({ cast: 'shot', castLands: true, explosion: 'burst' }),
        popping: skill({ cast: 'shot', castLands: true, explosion: 'pop' }),
        slash: skill({ cast: 'slash' }),
        poke: skill({ cast: 'thrust' }),
        slam: skill({ explosion: 'slam' }),
        carded: skill({ cast: 'shot', withBuff: { marked: { theme: card } } }),
        parted: skill({ cast: 'shot', variants: { late: { theme: card } } }),
    },
    items: {
        fireGloves: gloves({ fire: 1 }),
        leafGloves: gloves({ nature: 1 }),
        moonGloves: gloves({ astral: 1 }),
        mixedGloves: gloves({ fire: 1 / 3 }),
    },
    buffs: { marked: { seconds: 5 } },
    damageTypes: types as NonNullable<Content['damageTypes']>,
};

const spawn = (kind: string, glove?: string) => {
    const world = createWorld(1);
    const actor = spawnActor(world, content, kind, { x: 0, y: 0 });
    if (glove) actor.inventory = { bag: [], worn: { hands: { id: 99, kind: glove } } };
    return { world, actor };
};
const lookOf = (name: string, kind: string, glove?: string, variant = '') => {
    const { theme, look } = getSkillVfx(content, name, kind, variant, spawn(kind, glove).actor);
    return { theme, look };
};

describe('what a skill is made of', () => {
    it('is the main type of its user, with its look and its colours for effects', () => {
        expect(lookOf('volley', 'hero', 'fireGloves')).toEqual({ theme: fire, look: 'fire' });
        expect(lookOf('volley', 'hero')).toEqual({ theme: wine, look: 'physical' });
    });

    it('leaves cloth in its own colours with physical damage, and only tints it with Astral', () => {
        expect(lookOf('lash', 'hero')).toEqual({ theme: own, look: 'physical' });
        const tinted = color(0x202041);
        expect(lookOf('lash', 'hero', 'moonGloves')).toEqual({ theme: tinted, look: 'astral' });
        expect(lookOf('lash', 'hero', 'fireGloves')).toEqual({ theme: fire, look: 'fire' });
    });

    it('is only seen in the colours of a type without a look', () => {
        expect(lookOf('volley', 'hero', 'leafGloves')).toEqual({ theme: nature, look: undefined });
    });

    it('does not matter to skills and parts with a type or a theme of their own', () => {
        expect(lookOf('typed', 'hero')).toEqual({ theme: own, look: undefined });
        expect(lookOf('parted', 'hero', 'fireGloves', 'late')).toEqual({
            ...{ theme: card, look: undefined },
        });
    });

    it('never gives enemies a look, nor the colours of what players do', () => {
        expect(lookOf('volley', 'beast')).toEqual({ theme: own, look: undefined });
        expect(lookOf('volley', 'imp')).toEqual({ theme: fire, look: undefined });
    });
});

describe('what an effect tells the ground', () => {
    const see = (name: string, buff?: string) => {
        const { world, actor } = spawn('hero', 'fireGloves');
        if (buff) giveBuff(content, actor, buff, actor.id);
        const builder = createViewBuilder(content);
        builder.view(world.actors, { x: 0, y: 0 }, 0);
        const used = { actor: actor.id, kind: 'hero', skill: name, position: actor.position };
        builder.record([{ type: 'skill', ...used, facing: 0 }], 0);
        return builder.view(world.actors, { x: 0, y: 0 }, 1).effects[0];
    };

    it('is what something is really made of, if it has other colours', () => {
        const { theme, look, madeOf } = getSkillVfx(
            ...([content, 'parted', 'hero', 'late', spawn('hero', 'fireGloves').actor] as const),
        );
        const fromFire = { look: 'fire', theme: fire };
        expect({ theme, look, madeOf }).toEqual({ theme: card, look: undefined, madeOf: fromFire });
        const shot = see('carded', 'marked');
        expect(shot).toMatchObject({ theme: card, madeOf: fromFire });
        expect(shot).not.toHaveProperty('look');
        expect(see('volley')).not.toHaveProperty('madeOf');
    });

    it('is that a shot is heavy if it bursts, but not if that is only a pop', () => {
        expect(see('burst')).toMatchObject({ isHeavy: true });
        expect(see('popping')).not.toHaveProperty('isHeavy');
        expect(see('volley')).not.toHaveProperty('isHeavy');
    });
});

describe('a hit', () => {
    const hitWith = (name: string, cause?: 'strike' | 'item') => {
        const { world, actor } = spawn('hero', 'fireGloves');
        const dummy = spawnActor(world, content, 'beast', { x: 2, y: 0 });
        const builder = createViewBuilder(content);
        builder.view(world.actors, { x: 0, y: 0 }, 0);
        actor.action = { skill: name, elapsed: 0, executed: true, aim: { x: 1, y: 0 } };
        const hit = { source: actor.id, target: dummy.id, amount: 1, damageType: 'fire' } as const;
        builder.record([{ type: 'hit', ...hit, ...(cause && { cause }) }], 0);
        const { effects } = builder.view(world.actors, { x: 0, y: 0 }, 1);
        return effects.find(({ style }) => style === 'impact');
    };

    it('is told apart if the weapon itself met them, rather than what flew from it or strikes by itself', () => {
        for (const name of ['slash', 'poke', 'slam'])
            expect(hitWith(name)).toMatchObject({ look: 'fire', isMelee: true });
        expect(hitWith('volley')).toMatchObject({ look: 'fire' });
        expect(hitWith('volley')).not.toHaveProperty('isMelee');
        expect(hitWith('slash', 'strike')).not.toHaveProperty('isMelee');
    });

    it('of an item looks like its damage type, whatever its wearer is doing', () => {
        expect(hitWith('volley', 'item')).toMatchObject({ look: 'fire', theme: fire });
        expect(hitWith('slash', 'item')).not.toHaveProperty('isMelee');
    });
});

describe('a fan', () => {
    const shoot = (name: string, glove?: string) => {
        const { world, actor } = spawn('hero', glove);
        const dummy = spawnActor(world, content, 'beast', { x: 2, y: 0 });
        const builder = createViewBuilder(content);
        const look = (time: number) => builder.view(world.actors, { x: 0, y: 0 }, time).effects;
        look(0);
        const used = { actor: actor.id, kind: 'hero', skill: name, position: actor.position };
        const fan = { shots: name === 'cards' ? 2 : 3, arc: 1 };
        builder.record([{ type: 'skill', ...used, facing: 0, fan }], 0);
        return { builder, look, actor, dummy };
    };

    it('is shared out between the types of its user', () => {
        const { look } = shoot('volley', 'mixedGloves');
        expect(look(1).map((shot) => [shot.look, shot.theme])).toEqual([
            ['physical', wine],
            ['fire', fire],
            ['physical', wine],
        ]);
    });

    it('keeps the themes that it brings', () => {
        const { look } = shoot('cards', 'mixedGloves');
        expect(look(1).map((shot) => [shot.look, shot.theme])).toEqual([
            [undefined, card],
            [undefined, card],
        ]);
    });

    it('hits with what the shot that hit was made of, whatever its user does by then', () => {
        const { builder, look, actor, dummy } = shoot('volley', 'mixedGloves');
        const hit = {
            source: actor.id,
            target: dummy.id,
            amount: 1,
            damageType: 'physical',
        } as const;
        // The one in the middle flies straight at it.
        builder.record([{ type: 'hit', ...hit }], 4);
        expect(look(4).filter(({ style }) => style === 'impact')).toMatchObject([
            { look: 'fire', theme: fire },
        ]);
    });
});

describe('healing', () => {
    const heal = (kind: string) => {
        const { world, actor } = spawn(kind);
        const builder = createViewBuilder(content);
        builder.view(world.actors, { x: 0, y: 0 }, 0);
        const healed = {
            source: actor.id,
            target: actor.id,
            amount: 3,
            damageType: 'fire',
        } as const;
        builder.record([{ type: 'heal', ...healed }], 0);
        return builder.view(world.actors, { x: 0, y: 0 }, 1).effects;
    };

    it('looks like its type on players, and only has its colours on enemies', () => {
        expect(heal('hero')).toMatchObject([{ style: 'mend', theme: fire, look: 'fire' }]);
        expect(heal('beast')).toMatchObject([{ style: 'mend', theme: fire }]);
        expect(heal('beast')[0]).not.toHaveProperty('look');
    });
});

describe('what is made of two types', () => {
    const cold = color(7);
    const pairs: Content = {
        ...content,
        items: {
            half: gloves({ fire: 0.5, cold: 0.5 }),
            colder: gloves({ fire: 0.3, cold: 0.7 }),
            hardly: gloves({ fire: 0.81, cold: 0.19 }),
            glowing: gloves({ fire: 0.3 }),
            unlisted: gloves({ fire: 0.5, nature: 0.5 }),
            special: gloves({ cold: 0.5, nature: 0.5 }),
            striking: gloves({ static: 0.5, fire: 0.5 }),
        },
        damageTypes: {
            ...types,
            cold: { name: 'Cold', theme: cold, vfx: { look: 'cold' } },
            static: { name: 'Static', theme: words, vfx: { look: 'static' } },
        } as NonNullable<Content['damageTypes']>,
        pairShapes: {
            ...{ physical: { fire: 'physical' }, fire: { cold: 'fire' } },
            cold: { nature: { shape: 'cold', theme: card } },
            ...{ static: { fire: { shape: 'static', theme: card, leaves: 'fire' } } },
        } as unknown as NonNullable<Content['pairShapes']>,
    };
    const see = (glove: string, kind = 'hero') => {
        const { theme, look } = getSkillVfx(pairs, 'volley', kind, '', spawn(kind, glove).actor);
        return { theme, look };
    };
    const blueFlame = { look: 'fire', theme: cold };

    it('has the shape of one and the colours of the other, whichever there is more of', () => {
        expect(see('half')).toEqual(blueFlame);
        expect(see('colder')).toEqual(blueFlame);
        expect(see('glowing')).toEqual({ look: 'physical', theme: fire });
    });

    it('has colours of its own if the pair names some', () => {
        expect(see('special')).toEqual({ look: 'cold', theme: card });
    });

    it('strikes as one and leaves the other behind if the pair says so, and so does each of a fan', () => {
        const striking = { look: 'static+fire', theme: card };
        expect(see('striking')).toEqual(striking);
        const { actor } = spawn('hero', 'striking');
        const seeFan = (glove: string) =>
            getFanDress(pairs, 'volley', 'hero', spawn('hero', glove).actor, 4);
        expect(seeFan('striking')).toEqual([striking, striking, striking, striking]);
        expect(new Set(seeFan('half').map((one) => one?.look)).size).toBe(2);
        expect(getSkillVfx(pairs, 'volley', 'imp', '', actor).look).toBeUndefined();
    });

    it('looks like one of them if there is hardly any of the other, or nothing is said', () => {
        expect(see('hardly')).toEqual({ look: 'fire', theme: fire });
        expect(see('unlisted')).toEqual({ look: 'fire', theme: fire });
    });

    it('can be shown whatever they wear', () => {
        shownElement.show(['cold', 'fire']);
        expect(see('hardly')).toEqual(blueFlame);
        shownElement.show(undefined);
    });
});

describe('an element that is shown instead', () => {
    afterEach(() => shownElement.show(undefined));

    it('takes the place of what players do, never of what enemies do', () => {
        shownElement.show('fire');
        expect(lookOf('volley', 'hero')).toEqual({ theme: fire, look: 'fire' });
        expect(lookOf('volley', 'beast')).toEqual({ theme: own, look: undefined });
        shownElement.show(undefined);
        expect(lookOf('volley', 'hero')).toEqual({ theme: wine, look: 'physical' });
    });

    it('is every type in turn for the shots of a fan, and changes nothing else', () => {
        shownElement.show('all');
        expect(lookOf('volley', 'hero')).toEqual({ theme: wine, look: 'physical' });
        const shown = Array.from({ length: 11 }, (_, shot) => shownElement.apply('fire', shot));
        expect(new Set(shown).size).toBe(10);
        expect(shown[10]).toBe(shown[0]);
    });
});
