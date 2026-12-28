import { setImmediate } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { content } from '../content/gameContent.ts';
import { giveBuff } from '../sim/buffs.ts';
import { controlActor } from '../sim/control.ts';
import type { SimEvent } from '../sim/events.ts';
import { createGroundSource } from '../sim/ground.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput, SkillSlot } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { createSkillPrediction } from './prediction.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

/** Briar against a dummy, on the server and as her client foresees it without lag. */
async function play(inputs: Partial<ActorInput>[]) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'warden', { x: 0, y: 0 });
    hero.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    giveBuff(content, hero, 'sap', hero.id, { stacks: 100 });
    const dummy = spawnActor(world, content, 'targetDummy', { x: 2, y: 0 });
    dummy.health = 1e6;
    const [served, predicted]: [string[], string[]] = [[], []];
    const describe = (event: SimEvent) =>
        event.type === 'hit' && event.source === hero.id && !event.cause && !('unforeseen' in event)
            ? 'hit'
            : event.type === 'explosion' && event.source === hero.id && !event.damageType
              ? 'explosion'
              : undefined;
    const ground = createGroundSource(content)(world);
    const prediction = createSkillPrediction(
        content,
        (event) => {
            const what = describe(event);
            if (what) predicted.push(what);
        },
        () => ground,
    );
    const player = structuredClone(hero);
    for (const wanted of inputs) {
        const input: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 40, y: 0 }, ...wanted };
        prediction.tick(player, [structuredClone(dummy)]);
        controlActor(player, input, content, ground, (action, late) =>
            prediction.start(player, action, late),
        );
        await setImmediate();
        for (const event of await simulation.step(new Map([[hero.id, input]]))) {
            const what = describe(event);
            if (what) served.push(what);
        }
        // Its buffs and stamina are what the server says.
        player.buffs = structuredClone(hero.buffs);
    }
    return { served, predicted };
}

const slotOf = (skill: string): SkillSlot =>
    (content.classes.warden.skills as readonly string[]).indexOf(skill);
const hold = (skill: string, ticks: number): Partial<ActorInput>[] =>
    Array.from({ length: ticks }, () => ({ skill: slotOf(skill) }));
const idle = (ticks: number) => Array.from({ length: ticks }, () => ({}));

it('shows as many punches as a tap of Hoofboxing deals', async () => {
    const { served, predicted } = await play([...hold('hoofboxing', 2), ...idle(90)]);
    expect(served.length).toBeGreaterThan(1);
    expect(predicted.length).toBe(served.length);
});

it('shows as many punches as Hoofboxing deals, however long it is held', async () => {
    const wrong = [];
    for (let ticks = 40; ticks < 70; ticks++) {
        const { served, predicted } = await play([...hold('hoofboxing', ticks), ...idle(60)]);
        if (served.length !== predicted.length)
            wrong.push({ ticks, served: served.length, predicted: predicted.length });
    }
    expect(wrong).toEqual([]);
});
