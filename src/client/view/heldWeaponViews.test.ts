import { expect, it } from 'vitest';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import { changeInventory } from '../../sim/inventory.ts';
import type { ItemDef, SlotDef } from '../../sim/items.ts';
import type { Actor } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { EFFECT_SECONDS } from '../render/renderer.ts';
import { createViewBuilder } from './viewBuilder.ts';

const slot = (name: string): SlotDef => ({
    ...{ name, label: name, takes: 'weapon' },
    at: { x: 0, y: 0 },
    size: { width: 1, height: 1 },
});
const body = { size: { width: 4, height: 4 }, slots: [slot('mainHand'), slot('offHand')] };
const spear: ItemDef = {
    ...{ name: 'Spear', icon: '', wornOn: 'weapon', shape: ['#'], fills: 2 },
    wornModel: { name: 'spear', color: 0x6fca4f },
    weapon: { kind: 'spear', fights: 'melee', power: 'attack', damage: { min: 1, max: 1 } },
};
const hero = {
    team: 'players',
    radius: 0.5,
    moveSpeed: 1,
    acceleration: 1,
    maxHealth: 10,
} as const;
const content: Content = {
    room: { width: 10, height: 10 },
    actors: { hero: { ...hero, body, skills: [] } },
    skills: {
        shot: {
            ...{ windup: 0, recovery: 0.3, moveFactor: 1, area: { range: 10, arc: 0.1 } },
            vfx: { cast: 'thorn', castLands: true },
            execute() {},
        },
    },
    items: { spear },
};

/** What is drawn on someone who dropped a spear from the cursor on this slot. */
function wearOn(name: string) {
    const actor = spawnActor(createWorld(1), content, 'hero', { x: 0, y: 0 });
    const held = { id: 900, kind: 'spear' };
    const changed = changeInventory(
        content,
        { body, level: 1 },
        { bag: [], worn: {}, held },
        { type: 'wear', slot: name },
    );
    if (!changed) throw new Error('It does not fit');
    actor.inventory = changed;
    const [view] = createViewBuilder(content).view([actor], { x: 0, y: 0 }, 0).actors;
    return view?.worn ?? [];
}

it.each(['mainHand', 'offHand'])('shows a two-handed weapon in the main hand from %s', (name) => {
    expect(wearOn(name).map((worn) => worn.slot)).toEqual(['mainHand']);
});

it('ends a shot in the one it hits, and not in someone hit elsewhere', () => {
    const world = createWorld(1);
    const [shooter, near, far] = [0, 5, 9].map((x) =>
        spawnActor(world, content, 'hero', { x, y: 0 }),
    ) as [Actor, Actor, Actor];
    const builder = createViewBuilder(content);
    const look = (time: number) =>
        builder
            .view(world.actors, { x: 0, y: 0 }, time)
            .effects.filter(({ style, flights }) => style === 'thorn' && !flights?.[0]?.ended)
            .length;
    look(0);
    const shot = { kind: 'hero', skill: 'shot', position: shooter.position, facing: 0 };
    builder.record([{ type: 'skill', actor: shooter.id, ...shot }], 0);
    const hit = (target: Actor): SimEvent => ({
        ...{ type: 'hit', source: shooter.id, target: target.id },
        ...{ amount: 1, damageType: 'physical' },
    });
    // Halfway along its way of 10.
    const halfway = (EFFECT_SECONDS.thorn * TICK_RATE) / 2;
    expect(look(halfway)).toBe(1);
    builder.record([hit(far)], halfway);
    expect(look(halfway)).toBe(1);
    builder.record([hit(near)], halfway);
    expect(look(halfway)).toBe(0);
});
