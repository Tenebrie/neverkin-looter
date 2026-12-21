import { expect, it } from 'vitest';
import type { Actor } from '../sim/world.ts';
import { createLockOn, LOCK_ON_CODES } from './lockOn.ts';

const actorAt = (id: number, health = 10) => ({ id, health }) as Actor;
const [first, second] = [actorAt(1), actorAt(2)];
const everyone = [first, second];

it('locks on with the mouse buttons of the skill bar', () => {
    expect(LOCK_ON_CODES).toEqual(['Mouse0', 'Mouse2']);
});

it('stays on the one pressed on until the button is released, wherever the pointer goes', () => {
    const lockOn = createLockOn();
    expect(lockOn.update(false, first, everyone)).toBeUndefined();
    expect(lockOn.update(true, first, everyone)).toBe(first);
    expect(lockOn.update(true, undefined, everyone)).toBe(first);
    expect(lockOn.update(true, second, everyone)).toBe(first);
    expect(lockOn.update(false, second, everyone)).toBeUndefined();
    expect(lockOn.update(true, second, everyone)).toBe(second);
});

it('follows them as they are shown now', () => {
    const lockOn = createLockOn();
    lockOn.update(true, first, everyone);
    const moved = { ...first, position: { x: 3, y: 4 } };
    expect(lockOn.update(true, undefined, [moved, second])).toBe(moved);
});

it('locks on to nobody when the press starts on nobody, even if the pointer finds someone', () => {
    const lockOn = createLockOn();
    expect(lockOn.update(true, undefined, everyone)).toBeUndefined();
    expect(lockOn.update(true, first, everyone)).toBeUndefined();
});

it('ends when they die or are gone, and not again until the next press', () => {
    const lockOn = createLockOn();
    lockOn.update(true, first, everyone);
    expect(lockOn.update(true, first, [actorAt(1, 0), second])).toBeUndefined();
    expect(lockOn.update(true, first, everyone)).toBeUndefined();
    lockOn.update(false, undefined, everyone);
    lockOn.update(true, second, everyone);
    expect(lockOn.update(true, second, [first])).toBeUndefined();
});
