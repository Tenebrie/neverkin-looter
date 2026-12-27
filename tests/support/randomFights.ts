import type * as gameContent from '../../src/content/gameContent.ts';
import type * as affixes from '../../src/sim/affixes.ts';
import type { Rarity } from '../../src/sim/affixes.ts';
import type { Content } from '../../src/sim/content.ts';
import type { Item } from '../../src/sim/items.ts';
import { fitsSlot } from '../../src/sim/items.ts';
import { createRng } from '../../src/sim/rng.ts';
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
    Pick<typeof worlds, 'createWorld' | 'spawnActor'> &
    Pick<typeof affixes, 'rollItem'> & {
        /** Monsters that stay away, by their kinds. */
        without?: readonly string[];
    };

export interface FightTick {
    tick: number;
    world: World;
    events: readonly SimEvent[];
    /** What content threw. */
    errors: readonly string[];
}

const RARITIES: readonly Rarity[] = ['common', 'magic', 'rare', 'legendary'];
/** How often everyone is healed and gets other items, and more monsters come. In ticks. */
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

/** Puts any items into every slot of someone, of any level and rarity. Now and then, a slot stays empty. */
function dress({ content: game, rollItem }: FightGame, player: Actor, dice: Dice): void {
    const content: Content = game;
    const body = content.bodies?.[player.body ?? ''];
    if (!player.inventory || !body) return;
    const rng = createRng(dice.roll(1e9));
    const make = (takes: string): Item | undefined => {
        const fitting = Object.entries(content.items ?? {}).filter(([, def]) =>
            fitsSlot(def, { takes }),
        );
        const [kind] = dice.pick(fitting) ?? [];
        if (kind === undefined || dice.isOneIn(6)) return undefined;
        const rarity = dice.pick(RARITIES) ?? 'common';
        return {
            id: 5000 + dice.roll(1e9),
            ...rollItem(content, kind, 1 + dice.roll(10), rarity, rng),
        };
    };
    const worn: Record<string, Item> = {};
    for (const { name, takes } of body.slots) {
        const item = make(takes);
        if (item) worn[name] = item;
    }
    // What fills both hands is in both.
    const large = [worn.mainHand, worn.offHand].find(
        (item) => item && content.items?.[item.kind]?.fills === 2,
    );
    if (large) Object.assign(worn, { mainHand: large, offHand: large });
    player.inventory = { ...player.inventory, worn };
}

const listMonsters = ({ actors }: Content): string[] =>
    Object.keys(actors)
        .filter((kind) => actors[kind]?.team === 'monsters')
        .sort();

/** Those that do something by themselves. */
const listBuffs = ({ buffs = {} }: Content): string[] =>
    Object.entries(buffs)
        .filter(([, def]) => def.casts || def.castsOnDeath || def.burstsInto || def.stats)
        .map(([name]) => name)
        .sort();

/** Everything that fights pick from at random. */
export const listChoices = (content: Content): string[] => [
    ...listMonsters(content),
    ...listBuffs(content),
];

/**
 * Plays a fight of every class against any monsters, with any items and buffs, where everyone does
 * something else every moment. The same seed always gives the same fight, in the town or in a rift.
 */
export async function* playFight(
    game: FightGame,
    seed: number,
    seconds: number,
): AsyncGenerator<FightTick> {
    const { createSimulation, createWorld, spawnActor } = game;
    const content: Content = game.content;
    const dice = createDice(seed * 7919);
    const world = createWorld(seed);
    const errors: string[] = [];
    const simulation = createSimulation(content, world, {
        ...strictHost,
        onError: (error) => errors.push((error as Error).message),
    });
    const isHere = (name: string) => !game.without?.includes(name);
    const monsters = listMonsters(content).filter(isHere);
    const buffs = listBuffs(content).filter(isHere);
    const players = [
        ...Object.entries(content.classes ?? {}).map(([kind, { bodies }], index) => {
            const body = bodies[seed % bodies.length];
            return spawnActor(world, content, kind, { x: index * 2, y: 0 }, { body });
        }),
        ...Object.keys(content.actors)
            .filter((kind) => {
                const { team, unplayed = false } = content.actors[kind] ?? {};
                return team === 'players' && !unplayed;
            })
            .map((kind) => spawnActor(world, content, kind, { x: -3, y: 2 })),
    ];
    for (const player of players) player.experience = EXPERIENCE;
    const [first, ...others] = players;
    if (first && seed % 2 === 0) {
        simulation.interventions.openRift(first, 1 + dice.roll(20));
        for (const player of others) simulation.interventions.send(player, first.position);
    }
    const ids = new Set(players.map(({ id }) => id));
    const plans = new Map<number, Plan>();

    const startRound = () => {
        for (const player of players) {
            dress(game, player, dice);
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
