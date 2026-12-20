import { createAbilities } from './abilities.ts';
import type { Disagreement } from './combat.ts';
import { createCombat } from './combat.ts';
import type { Content } from './content.ts';
import { actorDef } from './content.ts';
import { controlActor } from './control.ts';
import type { SimEvent } from './events.ts';
import { spreadActors } from './movement.ts';
import { updateSpawner } from './spawner.ts';
import type { Inputs, World } from './world.ts';

/** What the simulation needs from whatever runs it. */
export interface Host {
  /**
   * Must resolve only once no promise code is left to run, which takes a fresh turn of the event
   * loop. The world must not be changed from outside in the meantime.
   */
  settle: () => Promise<unknown>;
  /** Skill code threw. That use of the skill ends, and the game goes on. */
  onError: (error: unknown) => void;
  onDisagreement: (disagreement: Disagreement) => void;
}

export interface Simulation {
  readonly world: World;
  /**
   * Advances the world by one tick, and finishes once every ability has run as far as it can.
   * Actors without input or AI come to a stop.
   */
  step(inputs: Inputs): Promise<SimEvent[]>;
  /** Lets an actor decide for itself whether attacks touched it, through its input. */
  addJudge(id: number): void;
  removeActor(id: number): void;
}

/**
 * Runs a world. Everything in `World` is plain data, but abilities in progress are running code
 * and live only here. So a world can be copied, but a fight can't be resumed from the copy.
 */
export function createSimulation(content: Content, world: World, host: Host): Simulation {
  let events: SimEvent[] = [];
  let stepping = false;
  const emit = (event: SimEvent) => events.push(event);
  const combat = createCombat(
    content,
    world,
    emit,
    (id) => abilities.cancel(id),
    host.onDisagreement,
  );
  const abilities = createAbilities(content, world, combat, emit, host.onError, host.settle);

  const runTick = async (inputs: Inputs) => {
    world.tick++;
    updateSpawner(world, content);

    for (const actor of [...world.actors]) {
      const def = actorDef(content, actor.kind);
      if (actor.health <= 0) {
        if (def.respawnTime !== undefined && --actor.respawnIn <= 0) {
          actor.health = def.maxHealth;
          actor.position = { x: 0, y: 0 };
        }
        continue;
      }

      const input = inputs.get(actor.id) ?? def.think?.(world, content, actor);
      const turns = input === undefined || 'move' in input ? [input] : input;
      for (const turn of turns) {
        if (actor.health <= 0) break;
        controlActor(actor, turn, content, (action, ticksLate) =>
          abilities.start(actor, action, ticksLate),
        );
        await abilities.finishTurn();
        for (const verdict of turn?.verdicts ?? []) combat.judge(actor, verdict);
      }
    }

    combat.expire();
    await abilities.resume();
    spreadActors(world, content);
    world.actors = world.actors.filter(
      ({ kind, health }) => health > 0 || actorDef(content, kind).respawnTime !== undefined,
    );
  };

  return {
    world,
    async step(inputs) {
      if (stepping) throw new Error('step() was called before the previous one finished');
      stepping = true;
      try {
        await runTick(inputs);
      } finally {
        stepping = false;
      }
      const happened = events;
      events = [];
      return happened;
    },
    addJudge: (id) => combat.addJudge(id),
    removeActor(id) {
      combat.remove(id);
      abilities.cancel(id);
      world.actors = world.actors.filter((actor) => actor.id !== id);
    },
  };
}
