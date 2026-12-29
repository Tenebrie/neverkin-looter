import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import type { ActorDef, SkillDef } from './content.ts';
import { giveBuff } from './buffs.ts';
import { spawnEntity } from './entities.ts';
import type { ActorInput } from './world.ts';

const attack = (steps: 'in' | 'back'): SkillDef => ({
    ...{ windup: 0.2, recovery: 0.3, moveFactor: 0, area: { range: 2, arc: 1 }, followsAim: true },
    ...{ attack: 'light', steps },
    execute() {},
});
const skills = { strike: attack('in'), shot: attack('back') };
const names = Object.keys(skills) as (keyof typeof skills)[];
const body: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 100 },
    ...{ maxHealth: 100, skills: names },
};
const STEP = 0.15;
const rules = { light: STEP, heavy: STEP, walking: 1, lightBack: STEP, heavyBack: STEP };

let entered = 0;
function setup() {
    entered = 0;
    const fight = createSmallFight({
        actors: { fighter: body },
        skills,
        buffs: { nailed: { seconds: 60, moveFactor: 0, holds: true } },
        words: { lowHealth: 0.35, stationary: 1, recently: 4 },
        entities: { gate: { reach: 1, touch: () => void entered++ } },
    });
    fight.world.handling = { step: rules };
    return fight;
}
const still = { move: { x: 0, y: 0 }, aim: { x: 50, y: 0 } } satisfies Partial<ActorInput>;

describe('someone who attacks without walking', () => {
    it.each(names)('is still stationary after a %s', async (name) => {
        const fight = setup();
        const user = fight.spawn('fighter', [0, 0]);
        // Only those who wear things have a pace.
        user.inventory = { bag: [], worn: {} };
        fight.control(user, () => still);
        await fight.run(1.5);
        // Stationary, as `getWearerState` goes by it.
        expect(user.pace?.sinceRest).toBe(0);
        fight.control(user, () => ({ ...still, skill: names.indexOf(name) }));
        let longest = 0;
        let movedFor = 0;
        await fight.run(5, () => {
            longest = Math.max(longest, user.pace?.sinceRest ?? 0);
            if ((user.pace?.moved ?? 0) > 0 && user.pace?.still === 0) movedFor++;
            return false;
        });
        expect({ longest, movedFor }).toEqual({ longest: 0, movedFor: 0 });
    });

    it.each(names)('stays where they are held when they %s', async (name) => {
        const fight = setup();
        const user = fight.spawn('fighter', [0, 0]);
        giveBuff(fight.content, user, 'nailed', user.id);
        fight.control(user, () => ({ ...still, move: { x: 0, y: 1 } }));
        await fight.run(1);
        expect(user.position).toEqual({ x: 0, y: 0 });
        fight.control(user, () => ({ ...still, skill: names.indexOf(name) }));
        await fight.run(5);
        expect(Math.abs(user.position.x)).toBeLessThan(0.01);
    });

    it('isn’t taken through a portal behind them by their own shots', async () => {
        const fight = setup();
        const user = fight.spawn('fighter', [0, 0]);
        user.inventory = { bag: [], worn: {} };
        spawnEntity(fight.world, { kind: 'gate', position: { x: -1.3, y: 0 } });
        fight.control(user, () => still);
        await fight.run(1);
        expect(entered).toBe(0);
        fight.control(user, () => ({ ...still, skill: names.indexOf('shot') }));
        await fight.run(3);
        expect(entered).toBe(0);
    });
});
