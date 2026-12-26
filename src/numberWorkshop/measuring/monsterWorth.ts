import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDefOfKind } from '../../sim/content.ts';
import type { Host } from '../../sim/simulation.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { MeasuredMonster } from '../measurements.ts';
import { ENDLESS, VICTIM } from './plainContent.ts';

const SECONDS = 60;
/** Close enough for whoever has to come close, and far enough for whoever keeps away. */
const DISTANCE = 3;

/** What one monster deals to someone who just stands there, next to what it takes to kill it. */
export async function measureMonster(
    content: Content,
    kind: string,
    seed: number,
    host: Host,
): Promise<MeasuredMonster> {
    const world = createWorld(seed);
    const simulation = createSimulation(content, world, host);
    const victim = spawnActor(world, content, VICTIM, { x: 0, y: 0 });
    spawnActor(world, content, kind, { x: DISTANCE, y: 0 });
    let dealt = 0;
    for (let tick = 0; tick < SECONDS * TICK_RATE; tick++) {
        victim.position = { x: 0, y: 0 };
        victim.health = ENDLESS;
        await simulation.step(new Map());
        dealt += ENDLESS - victim.health;
    }
    const { maxHealth, unitSize = 1 } = getActorDefOfKind(content, kind);
    const [least, most] = typeof unitSize === 'number' ? [unitSize, unitSize] : unitSize;
    return {
        kind,
        unit: (least + most) / 2,
        health: maxHealth,
        damagePerSecond: dealt / SECONDS,
    };
}
