import { expect, it } from 'vitest';
import type { Item, SlotDef } from '../sim/items.ts';
import { listAllBodies } from '../sim/content.ts';
import { defineAffix } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import type { WeaponDef } from '../sim/weapons.ts';
import { getAffixValue } from '../sim/wornAffixes.ts';
import {
    describeFit,
    describePellets,
    getShownValues,
    imagineWearing,
    listChangedAffixes,
    makeRoomForCompared,
    placeCompared,
    placeComparedLeft,
    placeItemTooltip,
    wouldHold,
} from './itemTooltip.ts';
import { describeAffix, stressRolled } from './statText.ts';
import { content as game } from '../content/gameContent.ts';
import { UNKNOWN_KIND } from '../sim/loot.ts';

const slot = (
    name: string,
    label: string,
    takes: string,
    itemNames?: readonly string[],
): SlotDef => ({
    name,
    label,
    takes,
    ...(itemNames && { itemNames }),
    at: { x: 0, y: 0 },
    size: { width: 1, height: 1 },
});
const inHand = ['One-Handed', 'Two-Handed'];
const body = {
    slots: [
        slot('front', 'Hooves', 'hooves'),
        slot('hind', 'Hooves', 'hooves'),
        slot('left', 'Left Hand', 'weapon', inHand),
        slot('right', 'Right Hand', 'weapon', inHand),
        slot('ear', 'Left Ear', 'ring'),
        slot('nose', 'Nose', 'ring'),
    ],
};
const otherBody = {
    slots: [
        slot('head', 'Hat', 'head'),
        slot('legs', 'Legs', 'legs'),
        slot('skirt', 'Skirt', 'legs'),
        slot('hand', 'Hand', 'weapon'),
    ],
};
const bodies = [body, otherBody];

it('names slots of the same label once', () => {
    expect(describeFit({ wornOn: 'hooves' }, body, bodies)).toEqual({
        text: 'Hooves',
        fits: true,
    });
});

it('names every place of what is made for several, the own one first', () => {
    const wornOn = ['hooves', 'head'];
    expect(describeFit({ wornOn }, body, bodies)).toEqual({ text: 'Hooves or Hat', fits: true });
});

it('names what goes in several slots as those say, by how many it fills, and otherwise each of them', () => {
    const nameOf = (def: Parameters<typeof describeFit>[0]) => describeFit(def, body, bodies).text;
    expect(nameOf({ wornOn: 'weapon' })).toBe('One-Handed');
    expect(nameOf({ wornOn: 'weapon', fills: 2 })).toBe('Two-Handed');
    expect(nameOf({ wornOn: 'ring' })).toBe('Left Ear or Nose');
    expect(nameOf({ wornOn: 'ring', fills: 2 })).toBe('Left Ear and Nose');
});

it('names what fits only one of the hands after that hand', () => {
    const hands = {
        slots: [
            slot('left', 'Left Hand', 'weapon', inHand),
            slot('right', 'Right Hand', 'shield', inHand),
        ],
    };
    expect(describeFit({ wornOn: 'shield' }, hands, [hands])).toEqual({
        text: 'Right Hand',
        fits: true,
    });
});

it('names the slot that the body lacks, as other bodies call it, as unmet', () => {
    expect(describeFit({ wornOn: 'head' }, body, bodies)).toEqual({ text: 'Hat', fits: false });
    expect(describeFit({ wornOn: 'hooves' }, otherBody, bodies)).toEqual({
        text: 'Hooves',
        fits: false,
    });
    expect(describeFit({ wornOn: ['head', 'legs'] }, body, bodies).text).toBe(
        'Hat or Legs or Skirt',
    );
    // Too few of them is the same as none, and those it takes at once are named together.
    expect(describeFit({ wornOn: 'weapon', fills: 2 }, otherBody, bodies)).toEqual({
        text: 'Two-Handed',
        fits: false,
    });
    // What no body has is named after what it takes.
    expect(describeFit({ wornOn: 'tail' }, body, bodies)).toEqual({ text: 'Tail', fits: false });
});

const room = { width: 1000, height: 600 };
const size = { width: 300, height: 200 };

it('places the tooltip below and left of the pointer, and elsewhere only without room', () => {
    expect(placeItemTooltip({ x: 900, y: 100 }, size, room)).toEqual({ x: 588, y: 112 });
    // As far left as it fits, and too low, it goes up to the edge.
    expect(placeItemTooltip({ x: 320, y: 500 }, size, room)).toEqual({ x: 8, y: 392 });
    expect(placeItemTooltip({ x: 319, y: 100 }, size, room)).toEqual({ x: 331, y: 112 });
    // Never past the left and top edges.
    expect(placeItemTooltip({ x: 200, y: 0 }, { width: 990, height: 700 }, room)).toEqual({
        x: 8,
        y: 8,
    });
});

it('places what is compared left of the tooltip: in a row, or below each other where that is too narrow', () => {
    const [first, second] = [
        { width: 300, height: 200 },
        { width: 300, height: 250 },
    ];
    const window = { width: 1400, height: 600 };
    expect(placeComparedLeft({ left: 700, top: 100 }, [first, second], window)).toEqual([
        { x: 396, y: 100 },
        { x: 92, y: 100 },
    ]);
    // The taller one is only as much higher as it has to be.
    expect(placeComparedLeft({ left: 700, top: 360 }, [first, second], window)).toEqual([
        { x: 396, y: 360 },
        { x: 92, y: 342 },
    ]);
    expect(placeComparedLeft({ left: 600, top: 100 }, [first, second], window)).toEqual([
        { x: 296, y: 100 },
        { x: 296, y: 304 },
    ]);
    // Too tall for that, or without room for even one.
    const tall = { width: 300, height: 400 };
    expect(placeComparedLeft({ left: 600, top: 100 }, [first, tall], window)).toBeUndefined();
    expect(placeComparedLeft({ left: 300, top: 100 }, [first], window)).toBeUndefined();
});

it('stays in its corner for an item on the ground, wherever the pointer is', () => {
    const corner = { x: 976, y: 472 };
    expect(placeItemTooltip({ x: 100, y: 300 }, size, room, corner)).toEqual({ x: 676, y: 272 });
    expect(placeItemTooltip({ x: 900, y: 50 }, size, room, corner)).toEqual({ x: 676, y: 272 });
    // Too tall for the window, it stays below its top.
    const tall = { width: 300, height: 590 };
    expect(placeItemTooltip({ x: 100, y: 300 }, tall, room, corner)).toEqual({ x: 676, y: 8 });
});

it('goes above the pointer for what is low on the screen', () => {
    expect(placeItemTooltip({ x: 900, y: 500 }, size, room, undefined, true)).toEqual({
        x: 588,
        y: 500 - 12 - size.height,
    });
    expect(placeItemTooltip({ x: 900, y: 50 }, size, room, undefined, true).y).toBe(8);
});

it('compares to the left, or else to the right, and leaves out what has no room', () => {
    expect(placeCompared({ left: 700, right: 900 }, [300, 300], 1000)).toEqual([396, 92]);
    expect(placeCompared({ left: 200, right: 400 }, [300, 300], 1000)).toEqual([404, undefined]);
});

it('makes room for what an item is compared with, if the window has any', () => {
    const at = (left: number, widths: number[], room = 1400) => {
        const moved = makeRoomForCompared({ left, right: left + 400 }, widths, room);
        return [moved, ...placeCompared({ left: moved, right: moved + 400 }, widths, room)];
    };
    // Enough on the left, or on the right.
    expect(at(900, [400, 400])).toEqual([900, 496, 92]);
    expect(at(100, [400])).toEqual([100, 504]);
    // Too little on either side.
    expect(at(500, [400, 400])).toEqual([500, 96, 904]);
    expect(at(500, [400, 400], 1250)).toEqual([816, 412, 8]);
    expect(at(300, [400], 1000)).toEqual([412, 8]);
    // Too narrow for all.
    expect(at(500, [400, 400], 1000)).toEqual([592, 188, undefined]);
});

it('names a place that only a body of classes has, as that body does', () => {
    const slots = [slot('back', 'Barding', 'back')];
    const classBody = { slots, size: { width: 1, height: 1 }, name: 'Beast' };
    const known = { actors: {}, skills: {}, room: { width: 1, height: 1 } };
    const stats = { radius: 1, moveSpeed: 1, acceleration: 1, maxHealth: 1, height: 1 };
    const all = listAllBodies({ ...known, bodies: { beast: { ...classBody, ...stats } } });
    expect(describeFit({ wornOn: 'back' }, body, all)).toEqual({ text: 'Barding', fits: false });
});

it('judges what isn’t worn as if it was put on now', () => {
    const weapon: WeaponDef = {
        ...{ kind: 'blade', fights: 'melee', power: 'attack' },
        damage: { min: 1, max: 1 },
    };
    const look = { icon: '', shape: ['#'], wornOn: 'weapon', weapon };
    const content: Content = {
        room: { width: 10, height: 10 },
        skills: {},
        actors: {
            hero: {
                ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
                ...{ skills: [], body: { ...body, size: { width: 4, height: 4 } } },
            },
        },
        items: { foil: { ...look, name: 'Foil' }, pike: { ...look, name: 'Pike', fills: 2 } },
        affixes: {
            alone: defineAffix({
                ...{ name: 'Alone', kind: 'prefix', family: 'a', rollsOn: { weapon: 'any' } },
                tiers: [{ level: 1, min: 1, max: 1 }],
                when: {
                    text: 'Alone',
                    holds: ({ isSingleWielding }) => isSingleWielding,
                    stats: () => ({ armor: 1 }),
                },
            }),
        },
    };
    const foil = { id: 1, kind: 'foil', affixes: [{ id: 'alone', value: 1 }] };
    const other = { id: 2, kind: 'foil' };
    const pike = { id: 3, kind: 'pike' };
    const holds = (worn: Record<string, typeof other>) => {
        const hero = spawnActor(createWorld(), content, 'hero', { x: 0, y: 0 });
        hero.inventory = { bag: [], worn };
        return wouldHold(content, hero, foil, 'alone');
    };
    expect(holds({})).toBe(true);
    // It takes the place of what fills both hands, but goes beside what fills one.
    expect(holds({ left: pike, right: pike })).toBe(true);
    expect(holds({ left: other })).toBe(false);
    // What is worn is judged as it is.
    expect(holds({ left: foil })).toBe(true);
    expect(holds({ left: foil, right: other })).toBe(false);
});

it('says what affixes come to as if the item was put on now', () => {
    const weapon: WeaponDef = {
        ...{ kind: 'blade', fights: 'melee', power: 'attack' },
        damage: { min: 1, max: 1 },
    };
    const affix = (family: string) =>
        ({
            name: family,
            kind: 'prefix',
            family,
            rollsOn: { weapon: 'any' },
            tiers: [{ level: 1, min: 1, max: 1 }],
        }) as const;
    const content: Content = {
        room: { width: 10, height: 10 },
        skills: {},
        actors: {
            hero: {
                ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
                ...{ skills: [], body: { ...body, size: { width: 4, height: 4 } } },
            },
        },
        items: { foil: { name: 'Foil', icon: '', shape: ['#'], wornOn: 'weapon', weapon } },
        affixes: {
            bold: defineAffix({
                ...affix('bold'),
                needs: ({ isSingleWielding }) => isSingleWielding,
                power: [{ text: 'Bold: {power}', to: 'thisItem', share: (value) => value / 100 }],
            }),
            tough: defineAffix({ ...affix('tough'), stats: (value) => ({ armor: value }) }),
        },
    };
    const tough = { id: 'tough', value: 10 };
    const foil = { id: 1, kind: 'foil', affixes: [{ id: 'bold', value: 80 }, tough] };
    const read = (worn: Record<string, Item>) => {
        const hero = spawnActor(createWorld(), content, 'hero', { x: 0, y: 0 });
        hero.inventory = { bag: [], worn };
        const wearer = imagineWearing(content, hero, foil);
        const { value } = getAffixValue(content, wearer, foil, tough);
        return describeAffix(content, foil, { ...tough, value }).map(({ text }) => text);
    };
    expect(read({})).toEqual(['+18 armor']);
    expect(read({ left: foil })).toEqual(['+18 armor']);
    expect(read({ left: { id: 2, kind: 'foil' } })).toEqual(['+10 armor']);
    expect(describeAffix(content, foil, foil.affixes[0]!)).toEqual([
        { text: 'Bold: +80%', conditional: true },
    ]);
});

it('tries on nothing that nobody has discovered, as clients only know its shape', () => {
    const wearer = spawnActor(createWorld(1), game, 'dancer', { x: 0, y: 0 });
    const item = { id: 900, kind: UNKNOWN_KIND };
    expect(getShownValues(game, { item, unidentified: { shape: ['##'] } }, wearer)).toBe('');
});

it('tells what always counts from what has a condition, and lights only what rolled', () => {
    const read = (id: string) => {
        const [line, other] = [20, 41].map(
            (value) => describeAffix(game, { id: 1, kind: 'softBoots' }, { id, value })[0]?.text,
        );
        return stressRolled(line ?? '', other);
    };
    expect(read('mightAgainstBurning')).toBe('Gain *+20* might against [[Burning]] enemies');
    expect(read('ofTheSidestep')).toMatch(/^Gain \*\+20\* might for [\d.]+ s after dodging$/);
    expect(stressRolled('+9 armor', '+19 armor')).toBe('*+9* armor');
});

it('knows which affixes are new, or have another value', () => {
    const item = (...affixes: [string, number][]) => ({
        ...{ id: 1, kind: 'foil' },
        affixes: affixes.map(([id, value]) => ({ id, value })),
    });
    const before = item(['might', 6], ['haste', 5]);
    expect(listChangedAffixes(before, item(['might', 7], ['haste', 5]))).toEqual(['might']);
    expect(listChangedAffixes(before, item(['might', 6], ['haste', 5], ['armor', 1]))).toEqual([
        'armor',
    ]);
    expect(listChangedAffixes(before, item(['haste', 5]))).toEqual([]);
    expect(listChangedAffixes({ id: 1, kind: 'foil' }, before)).toEqual(['might', 'haste']);
});

it('says what a weapon trades for its pellets', () => {
    expect(describePellets({ count: 6, less: 0.75 })).toBe(
        'Shoots 6 pellets, each deals 75% less damage',
    );
});

it('tries something on in the slot that the player chose, or else where a right click puts it', () => {
    const hero = spawnActor(createWorld(1), game, 'dancer', { x: 0, y: 0 });
    const [main, off, other] = [1, 2, 3].map((id) => ({ id, kind: 'harbourCutlass' })) as [
        Item,
        Item,
        Item,
    ];
    hero.inventory = { bag: [], worn: { mainHand: main, offHand: off } };
    const wornIn = (slot?: string) => imagineWearing(game, hero, other, slot).inventory?.worn;
    expect(wornIn()).toEqual({ mainHand: other, offHand: off });
    expect(wornIn('offHand')).toEqual({ mainHand: main, offHand: other });
    // Not where it doesn't go.
    expect(wornIn('head')).toEqual({ mainHand: main, offHand: off });
});
