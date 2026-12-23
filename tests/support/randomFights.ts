import type * as gameContent from '../../src/content/gameContent.ts';
import type { Content } from '../../src/sim/content.ts';
import type { SimEvent } from '../../src/sim/events.ts';
import type * as simulation from '../../src/sim/simulation.ts';
import type * as worlds from '../../src/sim/world.ts';
import type { Actor, ActorInput, SkillSlot, Vec2, World } from '../../src/sim/world.ts';
import type { Dice } from './randomRuns.ts';
import { createDice } from './randomRuns.ts';
import { strictHost } from './host.ts';

/** What fights are made of, passed in so that those of another commit can be played as well. */
export type FightGame = Pick<typeof gameContent, 'content'> &
    Pick<typeof simulation, 'createSimulation'> &
    Pick<typeof worlds, 'createWorld' | 'spawnActor'>;

export interface FightTick {
    tick: number;
    world: World;
    events: readonly SimEvent[];
    /** What content threw. */
    errors: readonly string[];
}

/** How often everyone is healed and gets other weapons, and more monsters come. In ticks. */
const ROUND = 240;
const MOST_ACTORS = 40;
/** More experience than anyone needs for every skill. */
const EXPERIENCE = 1e7;
const SLOTS: readonly SkillSlot[] = [0, 0, 1, 2, 3, 4, 5, 'secondary', 'dodge'];

/** What someone does until that tick. */
interface Plan {
    until: number;
    move: Vec2;
    skill: SkillSlot;
}

/** Puts any weapon into both hands of someone who has hands, or one into each. */
function rearm(content: Content, player: Actor, dice: Dice): void {
    if (!player.inventory || !content.bodies?.[player.body ?? '']) return;
    const weapons = Object.entries(content.items ?? {}).filter(([, { weapon }]) => weapon);
    const make = () => {
        const [kind = '', def] = dice.pick(weapons) ?? [];
        return { item: { id: 5000 + dice.roll(1e6), kind }, isLarge: def?.fills === 2 };
    };
    const worn = { ...player.inventory.worn };
    delete worn.mainHand;
    delete worn.offHand;
    const isBare = dice.isOneIn(6);
    const { item, isLarge } = make();
    const other = isLarge ? item : dice.isOneIn(2) ? make().item : undefined;
    player.inventory = {
        ...player.inventory,
        worn: isBare ? worn : { ...worn, mainHand: item, ...(other && { offHand: other }) },
    };
}

/**
 * Plays a fight of every class against any monsters, with any weapons and buffs, where everyone does
 * something else every moment. The same seed always gives the same fight, in the town or in a rift.
 */
export async function* playFight(
    { content: game, createSimulation, createWorld, spawnActor }: FightGame,
    seed: number,
    seconds: number,
): AsyncGenerator<FightTick> {
    const content: Content = game;
    const dice = createDice(seed * 7919);
    const world = createWorld(seed);
    const errors: string[] = [];
    const simulation = createSimulation(content, world, {
        ...strictHost,
        onError: (error) => errors.push((error as Error).message),
    });
    const monsters = Object.keys(content.actors)
        .filter((kind) => content.actors[kind]?.team === 'monsters')
        .sort();
    const buffs = Object.entries(content.buffs ?? {})
        .filter(([, def]) => def.casts || def.castsOnDeath || def.burstsInto || def.stats)
        .map(([name]) => name)
        .sort();
    const players = [
        ...Object.entries(content.classes ?? {}).map(([kind, { bodies }], index) => {
            const body = bodies[seed % bodies.length];
            return spawnActor(world, content, kind, { x: index * 2, y: 0 }, { body });
        }),
        ...Object.keys(content.actors)
            .filter((kind) => content.actors[kind]?.team === 'players')
            .map((kind) => spawnActor(world, content, kind, { x: -3, y: 2 })),
    ];
    for (const player of players) {
        player.experience = EXPERIENCE;
        if (seed % 2 === 0) simulation.interventions.openRift(player, 1 + dice.roll(20));
    }
    const ids = new Set(players.map(({ id }) => id));
    const plans = new Map<number, Plan>();

    const startRound = () => {
        for (const player of players) {
            rearm(content, player, dice);
            simulation.interventions.restore(player);
        }
        if (world.actors.length >= MOST_ACTORS) return;
        const { x, y } = dice.pick(players)?.position ?? { x: 0, y: 0 };
        for (let count = 0; count < 6; count++) {
            const at = { x: x + dice.roll(16) - 8, y: y + dice.roll(12) - 6 };
            const kind = dice.pick(monsters) ?? '';
            const has = Array.from({ length: dice.roll(4) }, () => [dice.pick(buffs) ?? '', 1]);
            simulation.interventions.spawnUnit(
                kind,
                1,
                at,
                { position: { x, y } },
                {
                    buffs: Object.fromEntries(has) as Record<string, number>,
                },
            );
        }
    };

    const decide = (player: Actor, tick: number): ActorInput => {
        const last = plans.get(player.id);
        const angle = (dice.roll(8) * Math.PI) / 4;
        const plan: Plan =
            last && tick < last.until
                ? last
                : {
                      until: tick + 8 + dice.roll(50),
                      move: dice.isOneIn(3)
                          ? { x: 0, y: 0 }
                          : { x: Math.cos(angle), y: Math.sin(angle) },
                      skill: dice.isOneIn(40) ? 'recall' : (dice.pick(SLOTS) ?? 0),
                  };
        plans.set(player.id, plan);
        const distanceTo = ({ position: { x, y } }: Actor) =>
            Math.hypot(x - player.position.x, y - player.position.y);
        const [foe] = world.actors
            .filter(({ id, health }) => health > 0 && !ids.has(id))
            .sort((a, b) => distanceTo(a) - distanceTo(b));
        const { move, skill } = plan;
        return {
            move,
            aim: { ...(foe ?? player).position },
            ...(skill !== undefined && { skill }),
        };
    };

    for (let tick = 0; tick < seconds * 60; tick++) {
        if (tick % ROUND === 0) startRound();
        const inputs = new Map(players.map((player) => [player.id, decide(player, tick)]));
        const events = await simulation.step(inputs);
        yield { tick, world, events, errors: errors.splice(0) };
    }
}
