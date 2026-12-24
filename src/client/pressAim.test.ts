import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import { createPressAim, getAimedSlot } from './pressAim.ts';

const spot = { x: 3, y: 1 };

it('keeps the place or the one that a tap was meant for', () => {
    const aim = createPressAim();
    const nobody = () => undefined;
    expect(aim.find(1, nobody)).toBeUndefined();
    aim.point(1, { at: spot });
    aim.point(2, { at: spot, who: { id: 7, isAlly: true } });
    expect(aim.find(1, nobody)).toEqual({ at: spot });
    const moved = { x: 5, y: 5 };
    expect(aim.find(2, () => moved)).toEqual({ at: moved, who: { id: 7, isAlly: true } });
    // Gone, they are where they were last, and nobody is meant anymore.
    expect(aim.find(2, nobody)).toEqual({ at: moved });
});

const basics = { windup: 0.2, recovery: 0.2, moveFactor: 1, area: { range: 1, arc: 1 } };
const content = {
    actors: { hero: { team: 'players', skills: ['jab', 'run'], dodge: 'roll' } },
    skills: {
        jab: basics,
        run: { ...basics, carries: { by: 'dash' } },
        roll: { ...basics, interrupts: true },
    },
} as unknown as Content;
const using = (skill?: string, executed = false) =>
    ({
        ...{ kind: 'hero', buffs: {}, cooldowns: {}, experience: 0 },
        action: skill === undefined ? null : { skill, executed, elapsed: 1 },
    }) as unknown as Actor;

it('aims for the skill in use before the one that waits for it', () => {
    expect(getAimedSlot(content, using(), 1)).toBe(1);
    expect(getAimedSlot(content, using('jab'), 1)).toBe(0);
    expect(getAimedSlot(content, using('jab', true), undefined)).toBe(0);
    // It doesn't wait.
    expect(getAimedSlot(content, using('jab'), 'dodge')).toBe('dodge');
    // Steered while it carries us along.
    expect(getAimedSlot(content, using('run', true), undefined)).toBeUndefined();
});
