import { expect, it } from 'vitest';
import type { ActorDef, Content } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import {
    AIM_EASE_TICKS,
    createAimEase,
    createLockOn,
    createLockOnMark,
    describeLockOn,
    isSteering,
    LOCK_OFF_SECONDS,
    LOCK_ON_CODES,
} from './lockOn.ts';

const actorAt = (id: number, health = 10) => ({ id, health }) as Actor;
const [first, second] = [actorAt(1), actorAt(2)];
const everyone = [first, second];

it('locks on with every key and button of the skill bar, so that keys bound to skills do too', () => {
    expect(LOCK_ON_CODES).toEqual([
        'Mouse0',
        'Mouse2',
        'KeyC',
        'KeyQ',
        'KeyE',
        'KeyR',
        'Digit1',
        'Space',
    ]);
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

it('goes on to whoever the pointer is on when they die or are gone, while the button is held', () => {
    const lockOn = createLockOn();
    const dead = actorAt(1, 0);
    lockOn.update(true, first, everyone);
    expect(lockOn.update(true, second, [dead, second])).toBe(second);
    expect(lockOn.update(true, undefined, [dead, second])).toBe(second);
    // With nobody there, it waits for the next one that the pointer finds.
    expect(lockOn.update(true, undefined, [first])).toBeUndefined();
    expect(lockOn.update(true, first, [first])).toBe(first);
    // Never the dead one, as the pointer may still be on them.
    expect(lockOn.update(true, dead, [dead])).toBeUndefined();
    expect(lockOn.update(false, second, everyone)).toBeUndefined();
});

it('leaves the aim to the pointer while a skill carries its user wherever they aim, and only then', () => {
    const basics = { windup: 0.1, recovery: 0.2, moveFactor: 1, area: { range: 1, arc: 1 } };
    const dash = { by: 'dash', speed: () => 10 };
    const skills = {
        jab: basics,
        run: { ...basics, carries: { ...dash, steering: { by: 'aim', speed: 1 } } },
        roll: { ...basics, carries: { ...dash, steering: { by: 'moving', speed: 1 } } },
        bolt: { ...basics, carries: { ...dash, steering: 'none' } },
        leap: { ...basics, carries: { by: 'leap' } },
    };
    const during = (skill: string, executed = true) =>
        isSteering({ skills } as unknown as Content, {
            action: { skill, executed, elapsed: 1, aim: { x: 0, y: 0 } },
        });
    expect(Object.keys(skills).filter((skill) => during(skill))).toEqual(['run']);
    // It starts towards whoever it was meant for.
    expect(during('run', false)).toBe(false);
    expect(isSteering({ skills } as unknown as Content, { action: null })).toBe(false);
});

const body: ActorDef = {
    team: 'players',
    radius: 0.5,
    moveSpeed: 1,
    acceleration: 1,
    maxHealth: 10,
    skills: [],
};
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {
        big: { ...body, team: 'monsters', radius: 1.5 },
    },
    skills: {},
    buffs: { grown: { size: 2 } },
};

it('marks whoever is locked on to by their size, in the colour it is given', () => {
    const locked = { kind: 'big', buffs: {}, position: { x: 3, y: 4 } };
    expect(describeLockOn(content, locked, 0x112233, 0.5)).toEqual({
        position: { x: 3, y: 4 },
        radius: 1.5,
        age: 0.5,
        color: 0x112233,
    });
    const grown = { ...locked, buffs: { grown: { stacks: 1, ticksLeft: 10, source: 1 } } };
    expect(describeLockOn(content, grown, 0x112233, 0)).toMatchObject({ radius: 3 });
});

it('closes the mark in from when the lock begins, and shrinks it away where it ended', () => {
    const mark = createLockOnMark(content);
    const color = 0x112233;
    const locked = { id: 5, kind: 'big', buffs: {}, position: { x: 3, y: 4 } };
    expect(mark.update(undefined, color, 1)).toBeUndefined();
    expect(mark.update(locked, color, 2)?.age).toBe(0);
    const held = mark.update({ ...locked, position: { x: 6, y: 4 } }, color, 2.5);
    expect(held).toMatchObject({ age: 0.5, position: { x: 6, y: 4 } });
    expect(held).not.toHaveProperty('fade');
    // Ended: it stays where they were, fading.
    expect(mark.update(undefined, color, 3)).toMatchObject({ position: { x: 6, y: 4 }, fade: 0 });
    const half = mark.update(undefined, color, 3 + LOCK_OFF_SECONDS / 2);
    expect(half?.fade).toBeCloseTo(0.5);
    expect(mark.update(undefined, color, 3 + LOCK_OFF_SECONDS)).toBeUndefined();
    expect(mark.update(undefined, color, 4)).toBeUndefined();
    // A new lock starts afresh.
    expect(mark.update(locked, color, 5)?.age).toBe(0);
});

it('has a mark that is never younger than new, also if time is set back', () => {
    const mark = createLockOnMark(content);
    const locked = { id: 5, kind: 'big', buffs: {}, position: { x: 3, y: 4 } };
    mark.update(locked, 0, 10);
    expect(mark.update(locked, 0, 4)?.age).toBe(0);
    expect(mark.update(locked, 0, 4.5)?.age).toBe(0.5);
    expect(mark.update(undefined, 0, 4.5)?.fade).toBe(0);
    expect(mark.update(undefined, 0, 2)?.fade).toBe(0);
});

it('turns the aim back to the pointer over a moment when the lock ends, around the player', () => {
    const ease = createAimEase();
    const center = { x: 0, y: 0 };
    const pointer = { x: -4, y: 0 };
    expect(ease.update(center, undefined, pointer)).toEqual(pointer);
    expect(ease.update(center, { x: 0, y: 2 }, pointer)).toEqual({ x: 0, y: 2 });
    const angles: number[] = [];
    for (let tick = 1; tick < AIM_EASE_TICKS; tick++) {
        const aim = ease.update(center, undefined, pointer);
        // Never through the player's feet.
        expect(Math.hypot(aim.x, aim.y)).toBeGreaterThanOrEqual(2 - 1e-9);
        angles.push(Math.atan2(aim.y, aim.x));
    }
    // From straight down to straight left, a little further each tick.
    expect(angles[0]).toBeGreaterThan(Math.PI / 2);
    expect(angles.every((angle, index) => index === 0 || angle > (angles[index - 1] ?? 0))).toBe(
        true,
    );
    expect(ease.update(center, undefined, pointer)).toEqual(pointer);
});
