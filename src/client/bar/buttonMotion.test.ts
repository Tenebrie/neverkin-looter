import { expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import { getActorDefOfKind } from '../../sim/content.ts';
import { getSkillIn } from '../../sim/skills.ts';
import { SLOTS } from '../bindings.ts';
import { BIG_BUTTON, BUTTONS, ULTIMATE } from './barLayout.ts';
import type { ButtonState } from './buttonMotion.ts';
import { createButtonMotion } from './buttonMotion.ts';

const awake: ButtonState = {
    icon: undefined,
    hue: [1, 0, 0],
    light: [1, 1, 1],
    asleep: 0,
    isCooling: false,
    shines: false,
    isDown: false,
};
const cooling: ButtonState = { ...awake, asleep: 0.5, isCooling: true };
const all = (state: ButtonState) => BUTTONS.map(() => state);
const Q = BUTTONS.findIndex(({ slot }) => slot === 1);

const start = () => {
    const motion = createButtonMotion();
    const show = (state: ButtonState, seconds = 0) => {
        for (let i = 0; i < Math.max(1, seconds * 60); i++)
            motion.move(all(state), Math.min(seconds, 1 / 60));
        const { uMoments, uLit, uSwish } = motion.describe() as {
            uMoments: number[];
            uLit: number[];
            uSwish: number;
        };
        return {
            pressed: (index: number) => uMoments[index * 4] ?? 0,
            lit: (index: number) => uLit[index] ?? 0,
            swish: uSwish,
        };
    };
    return { motion, show };
};

it('has a button for every skill of every class', () => {
    for (const kind of Object.keys(content.classes)) {
        const actor = getActorDefOfKind(content, kind);
        const missing = SLOTS.map(({ slot }) => slot)
            .filter((slot) => getSkillIn(actor, slot) !== undefined)
            .filter((slot) => !BUTTONS.some((place) => place.slot === slot));
        expect(missing).toEqual([]);
    }
});

it('dips whenever it is pressed, also while it cools down, and comes back up', () => {
    const { motion, show } = start();
    show(cooling);
    motion.press(1);
    expect(show(cooling).pressed(Q)).toBe(1);
    // No skill was used, so nothing lights up.
    expect(show(cooling, 0.05).lit(Q)).toBe(0);
    expect(show(cooling, 0.5).pressed(Q)).toBeLessThan(0.01);
});

it('dips once for a press whose skill starts a moment later, and again for each use of a held key', () => {
    const { motion, show } = start();
    motion.press(1);
    const before = show(awake, 0.2).pressed(Q);
    motion.use(1);
    expect(show(awake).pressed(Q)).toBeLessThanOrEqual(before);
    show(awake, 0.4);
    motion.use(1);
    expect(show(awake).pressed(Q)).toBe(1);
});

it('lights up the mist for a skill, and sweeps it for the ultimate alone', () => {
    const { motion, show } = start();
    show(awake);
    motion.use(1);
    const used = show(awake, 0.05);
    expect(used.lit(Q)).toBeGreaterThan(0.5);
    expect(used.swish).toBeGreaterThan(5);
    motion.use(ULTIMATE);
    const swept = show(awake, 0.05);
    expect(swept.lit(BIG_BUTTON)).toBe(0);
    expect(swept.swish).toBeLessThan(0.1);
    expect(show(awake, 1).lit(Q)).toBe(0);
});

it('dips for every use of a held key, however quickly they follow each other', () => {
    for (const seconds of [0.1, 0.2, 0.3, 0.5]) {
        const { motion, show } = start();
        motion.press(1);
        for (let use = 0; use < 6; use++) {
            motion.use(1);
            expect(show(awake).pressed(Q)).toBe(1);
            show(awake, seconds);
        }
    }
});
