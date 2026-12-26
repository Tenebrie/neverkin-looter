import type { ActorDef, Content } from '../../src/sim/content.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import { createSimulation } from '../../src/sim/simulation.ts';
import type { Actor, ActorInput, Traits, Vec2 } from '../../src/sim/world.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';
import { content as game } from '../../src/content/gameContent.ts';
import { strictHost } from './host.ts';

/** Stands wherever it is put, and has plenty of health. */
export const BYSTANDER: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 },
    ...{ maxHealth: 1000, skills: [] },
};

/** What someone does, each tick anew. Without it, they stand still, or do as they like if they are a monster. */
type Acting = (tick: number) => Partial<ActorInput>;

/**
 * A few actors on open ground, with the game's own content apart from what is given, for tests of what a monster
 * does. Everyone may attack when they like.
 */
export function createSmallFight(changes: Partial<Content> = {}) {
    const content: Content = {
        ...game,
        ...changes,
        actors: { ...game.actors, bystander: BYSTANDER, ...changes.actors },
        skills: { ...game.skills, ...changes.skills },
        buffs: { ...game.buffs, ...changes.buffs },
    };
    const world = createWorld(1);
    world.auction = 'off';
    const simulation = createSimulation(content, world, strictHost);
    const acting = new Map<number, Acting>();
    const events: SimEvent[] = [];
    return {
        content,
        world,
        simulation,
        /** Everything that has happened so far. */
        events,
        spawn: (kind: string, [x, y]: readonly [number, number], traits?: Traits): Actor =>
            spawnActor(world, content, kind, { x, y }, traits),
        /** Has someone act like this from now on. */
        control: (actor: Actor, act: Acting): void => {
            acting.set(actor.id, act);
        },
        /** Has them do as they like again. */
        release: (actor: Actor): void => {
            acting.delete(actor.id);
        },
        /** Goes on for so many seconds, or until this holds. Returns whether it did. */
        run: async (seconds: number, until: () => boolean = () => false): Promise<boolean> => {
            for (let tick = 0; tick < seconds * 60; tick++) {
                const inputs = new Map(
                    [...acting].flatMap(([id, act]) => {
                        const actor = world.actors.find((one) => one.id === id);
                        if (!actor) return [];
                        const aim: Vec2 = { x: actor.position.x + 1, y: actor.position.y };
                        return [[id, { move: { x: 0, y: 0 }, aim, ...act(tick) }] as const];
                    }),
                );
                events.push(...(await simulation.step(inputs)));
                if (until()) return true;
            }
            return until();
        },
    };
}
export type SmallFight = ReturnType<typeof createSmallFight>;
