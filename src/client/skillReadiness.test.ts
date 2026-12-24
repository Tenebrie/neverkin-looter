import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import { isInUse, updateAction } from '../sim/skills.ts';
import type { SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { createSkillPresses } from './skillPresses.ts';
import { isSkillReady, mustWait } from './skillReadiness.ts';

// Presses as `main.ts` takes them each tick, for someone who holds the attack all the while.

const area = { range: 2, arc: 1 };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
            skills: ['swing'],
            dodge: 'roll',
            secondary: 'home',
        },
    },
    skills: {
        swing: { windup: 0.3, recovery: 0.32, moveFactor: 1, area, execute: () => {} },
        home: {
            ...{ windup: 1.8, recovery: 0.3, moveFactor: 1, area },
            interruptible: true,
            execute: () => {},
        },
        roll: {
            ...{ windup: 0, recovery: 0.3, cooldown: 2, moveFactor: 1, area },
            ...{ interrupts: true, evades: 0.2, execute: () => {} },
        },
    },
};

function play(isAttackHeld = true) {
    const hero = spawnActor(createWorld(1), content, 'hero', { x: 0, y: 0 });
    const presses = createSkillPresses();
    const started: { skill: string; tick: number }[] = [];
    let tick = 0;
    const run = (ticks: number) => {
        for (let count = 0; count < ticks; count++, tick++) {
            const skill = presses.take(
                (slot: SkillSlot) => isSkillReady(content, hero, slot),
                (slot) => isAttackHeld && slot === 0,
                (slot) => mustWait(content, hero, slot),
            );
            const before = hero.action;
            const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
            const wanted = skill === undefined ? input : { ...input, skill };
            updateAction(content, hero, wanted, () => {});
            if (skill === undefined || hero.action === before || !hero.action) continue;
            if (!isInUse(content, hero, skill)) continue;
            presses.used(skill);
            started.push({ skill: hero.action.skill, tick });
        }
    };
    return { presses, run, started, now: () => tick };
}

it('a dodge that was pressed while it cooled down does not happen a second later', () => {
    const { presses, run, started, now } = play();
    presses.add(0);
    run(10);
    presses.add('dodge');
    run(60);
    // In a panic, with most of a second still to go.
    presses.add('dodge');
    const pressedAt = now();
    run(150);
    const late = started.filter(({ skill, tick }) => skill === 'roll' && tick > pressedAt);
    expect(late.map(({ tick }) => tick - pressedAt)).toEqual([]);
});

it('a dodge that is pressed while it cools down is forgotten without an attack as well', () => {
    const { presses, run, started } = play(false);
    presses.add('dodge');
    run(70);
    presses.add('dodge');
    run(150);
    expect(started.filter(({ skill }) => skill === 'roll')).toHaveLength(1);
});

it('a second, impatient tap of a long wind-up does not start it all over once it is done', () => {
    // As Return to Town, whose second time would be in town.
    const { presses, run, started } = play(false);
    presses.add('secondary');
    run(60);
    presses.add('secondary');
    run(300);
    expect(started.map(({ skill }) => skill)).toEqual(['home']);
});
