import { expect, it } from 'vitest';
import { defineActor } from './defineActor.ts';

const base = {
    model: { name: 'capsule', color: 0, height: 1 },
    radius: 0.5,
    moveSpeed: 1,
    acceleration: 1,
    maxHealth: 1,
    skills: [],
} as const;

it('gives monsters a turning speed unless they have their own, and players none', () => {
    expect(defineActor({ ...base, team: 'monsters' }).turnSpeed).toBeGreaterThan(0);
    expect(defineActor({ ...base, team: 'monsters', turnSpeed: 2 }).turnSpeed).toBe(2);
    expect(defineActor({ ...base, team: 'players' }).turnSpeed).toBeUndefined();
});
