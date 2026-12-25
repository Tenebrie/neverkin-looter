import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { Actor, SkillSlot, Vec2 } from '../sim/world.ts';
import { createPressAim } from './pressAim.ts';

const basics = { windup: 0.2, recovery: 0.2, moveFactor: 1, area: { range: 1, arc: 1 } };
const content = {
    actors: { hero: { team: 'players', skills: ['jab', 'run', 'kick'], dodge: 'roll' } },
    skills: {
        ...{ jab: basics, kick: basics },
        run: { ...basics, carries: { by: 'dash' } },
        roll: { ...basics, interrupts: true },
    },
} as unknown as Content;
const using = (skill?: string, executed = false) =>
    ({
        ...{ kind: 'hero', buffs: {}, cooldowns: {}, experience: 0 },
        action: skill === undefined ? null : { skill, executed, elapsed: 1 },
    }) as unknown as Actor;
const spots: Record<number, Vec2> = { 7: { x: 5, y: 0 }, 8: { x: 0, y: 5 } };
const on = (id: number) => ({ at: spots[id] ?? { x: 0, y: 0 }, who: { id, isAlly: false } });

function setUp() {
    const aim = createPressAim();
    const held = new Set<SkillSlot>();
    const there = { ...spots };
    const find = (player: Actor, asked?: SkillSlot) =>
        aim.find(
            content,
            player,
            asked,
            (slot) => held.has(slot),
            (id) => there[id],
        );
    return { aim, held, there, find };
}

it('keeps the place or the one that a tap was meant for', () => {
    const { aim, there, find } = setUp();
    expect(find(using(), 0)).toBeUndefined();
    aim.press(0, on(7));
    there[7] = { x: 6, y: 6 };
    expect(find(using(), 0)).toEqual({ ...on(7), at: { x: 6, y: 6 } });
    // Gone, they are where they were last, and nobody is meant anymore.
    delete there[7];
    expect(find(using(), 0)).toEqual({ at: { x: 6, y: 6 } });
});

it('follows the pointer for as long as the key is down', () => {
    const { aim, held, find } = setUp();
    held.add(0);
    aim.press(0, on(7));
    aim.start(0);
    expect(find(using('jab'))).toBeUndefined();
    aim.point(0, on(8));
    held.clear();
    expect(find(using('jab'))?.who?.id).toBe(8);
});

it('keeps a skill on its target when the same key is pressed for the next one', () => {
    const { aim, held, find } = setUp();
    aim.press(0, on(7));
    aim.start(0);
    aim.press(0, on(8));
    held.add(0);
    aim.point(0, on(8));
    expect(find(using('jab'), 0)?.who?.id).toBe(7);
    held.clear();
    expect(find(using(), 0)?.who?.id).toBe(8);
});

it('aims for the skill in use before the one that waits for it, whichever slot it is in by now', () => {
    const { aim, find } = setUp();
    aim.press(2, on(8));
    aim.press('dodge', on(8));
    aim.press(0, on(7));
    aim.start(0);
    expect(find(using('jab'), 2)?.who?.id).toBe(7);
    const moved = { ...using('jab'), chosenSkills: { 0: 'kick', 2: 'jab' } };
    expect(find(moved)?.who?.id).toBe(7);
    // A dodge doesn't wait, and what carries us along is steered.
    expect(find(using('jab'), 'dodge')?.who?.id).toBe(8);
    expect(find(using('run', true))).toBeUndefined();
});
