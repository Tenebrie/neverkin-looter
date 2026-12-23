import { expect, it } from 'vitest';
import type { SkillBinding } from './bindings.ts';
import type { SkillState } from './pressMemory.ts';
import { createPressMemory, MEMORY_TICKS } from './pressMemory.ts';

const attack: SkillBinding = { code: 'Mouse0', label: 'LMB', slot: 0 };
const nuke: SkillBinding = { code: 'KeyQ', label: 'Q', slot: 1 };
const other: SkillBinding = { code: 'KeyE', label: 'E', slot: 2 };
/** Longer than a press is remembered by itself. */
const LONG = MEMORY_TICKS * 3;

const setup = () => {
    const memory = createPressMemory();
    const wait = (ticks: number, state: Partial<SkillState>) => {
        for (let tick = 0; tick < ticks; tick++)
            memory.next({
                isReady: () => true,
                mustWait: () => false,
                isHeld: () => false,
                ...state,
            });
    };
    const ask = (state: Partial<SkillState> = {}) =>
        memory.next({ isReady: () => true, mustWait: () => false, isHeld: () => false, ...state });
    return { memory, wait, ask };
};

it('keeps the latest press until the skill in use has ended, however long that takes', () => {
    const { memory, wait, ask } = setup();
    memory.press(other);
    memory.press(nuke);
    wait(LONG, { mustWait: () => true });
    expect(ask()).toBe(nuke.slot);
    memory.used(nuke.slot);
    // Only the latest: the one before it is long forgotten.
    expect(ask()).toBeUndefined();
});

it('soon forgets a press for a skill that has yet to cool down, also during another', () => {
    const { memory, wait, ask } = setup();
    memory.press(nuke);
    wait(LONG, { mustWait: () => true, isReady: () => false });
    expect(ask()).toBeUndefined();
});

it('soon forgets a press when nothing is in use', () => {
    const { memory, wait, ask } = setup();
    memory.press(nuke);
    wait(LONG, {});
    expect(ask()).toBeUndefined();
});

it('goes on with a held attack after the skill that was pressed during it', () => {
    const { memory, ask } = setup();
    const isHeld = (binding: SkillBinding) => binding === attack;
    memory.press(attack);
    memory.used(attack.slot);
    memory.press(nuke);
    expect(ask({ isHeld })).toBe(nuke.slot);
    memory.used(nuke.slot);
    expect(ask({ isHeld })).toBe(attack.slot);
});

it('asks for a waiting press again only once the skill in use has ended', () => {
    const { memory, wait, ask } = setup();
    memory.press(nuke);
    wait(MEMORY_TICKS, { mustWait: () => true });
    expect(ask({ mustWait: () => true })).toBeUndefined();
    expect(ask()).toBe(nuke.slot);
});

it('forgets a waiting press when another takes its place', () => {
    const { memory, wait, ask } = setup();
    memory.press(nuke);
    wait(LONG, { mustWait: () => true });
    memory.press(other);
    memory.used(other.slot);
    expect(ask()).toBeUndefined();
});
