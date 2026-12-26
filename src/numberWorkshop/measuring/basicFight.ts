import { getMaxHealth, getVesselSize } from '../../sim/actorStats.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getSkillDef } from '../../sim/content.ts';
import type { Inventory } from '../../sim/inventory.ts';
import { getSkillIn, hasNeeds, isReady } from '../../sim/skills.ts';
import type { Host } from '../../sim/simulation.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { Actor } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { EnemyCount } from '../expectedCurve.ts';
import type { FightDamage } from '../measurements.ts';
import { setLevel } from './gearedPlayer.ts';
import { ENDLESS, POST } from './plainContent.ts';

// Someone who stands in front of enemies that never fall and never move, and only uses their two basic skills.

/** What they do: only fill the resource, only spend one that never runs out, or both in turns. */
export type Routine = 'builder' | 'spender' | 'both';

export interface FightSetup {
    kind: string;
    level: number;
    enemies: EnemyCount;
    routine: Routine;
    seconds: number;
    seed: number;
    /** What they wear. What their class starts with, if missing. */
    worn?: Inventory['worn'];
}

export interface FightResult extends FightDamage<number> {
    /** The share of the time that went into filling the resource. */
    building: number;
}

/** How far away the first enemy stands. */
const DISTANCE = 2.6;
const SPACING = 0.7;
const ORIGIN = { x: 0, y: 0 };
/** From this share of a full resource on they spend it, as what fills it never lands exactly on it. */
const FULL = 0.95;
/** Whatever they do at first, such as a full resource to spend, is left out of the average for so long. */
const WARM_UP = 5;

const listVessel = (content: Content, actor: Actor) =>
    getActorDef(content, actor).vessel?.buffs ?? [];

const countResource = (content: Content, actor: Actor): number =>
    listVessel(content, actor).reduce((sum, name) => sum + (actor.buffs[name]?.stacks ?? 0), 0);

/** Fills it up, evenly if several things are in it, such as different cards. */
function fillResource(content: Content, actor: Actor): void {
    const names = listVessel(content, actor);
    const size = getVesselSize(content, actor) ?? 0;
    for (let index = 0; names.length > 0 && countResource(content, actor) < size - 1e-6; index++) {
        if (index > 1000) throw new Error(`Nothing fills what a ${actor.kind} spends`);
        giveBuff(content, actor, names[index % names.length]!, actor.id);
    }
}

function emptyResource(content: Content, actor: Actor): void {
    const names = listVessel(content, actor);
    actor.buffs = Object.fromEntries(
        Object.entries(actor.buffs).filter(([name]) => !names.includes(name)),
    );
}

/** The most that any stretch of so many ticks comes to. */
function findBest(ticks: readonly number[], length: number): number {
    let sum = 0;
    let best = 0;
    ticks.forEach((damage, index) => {
        sum += damage - (ticks[index - length] ?? 0);
        best = Math.max(best, sum);
    });
    return best;
}

const sumUp = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);

export async function runBasicFight(
    content: Content,
    { kind, level, enemies, routine, seconds, seed, worn }: FightSetup,
    host: Host,
): Promise<FightResult> {
    const world = createWorld(seed);
    const simulation = createSimulation(content, world, host);
    const me = spawnActor(world, content, kind, ORIGIN);
    setLevel(content, me, level);
    if (worn && me.inventory) me.inventory = { ...me.inventory, worn };
    const posts = Array.from({ length: enemies }, (_, index) => {
        const home = {
            x: DISTANCE + (index % 2) * SPACING,
            y: (index - (enemies - 1) / 2) * SPACING,
        };
        return { home, actor: spawnActor(world, content, POST, home) };
    });
    const spender = getSkillIn(content, me, 'secondary');
    if (spender === undefined) throw new Error(`A ${kind} has no spender`);
    /** Paid for with time instead, so there is nothing to fill first. */
    const waits = getSkillDef(content, spender).cooldown !== undefined;

    if (routine !== 'builder') fillResource(content, me);
    let isSpending = true;
    const ticks: number[] = [];
    const isBuilding: boolean[] = [];
    /** Where a round begins: the resource is empty and starts to fill. */
    const rounds: number[] = [];
    const choose = () => {
        if (routine === 'builder') return false;
        if (routine === 'spender') return true;
        // What is held goes on until they let go.
        if (me.action && !getSkillDef(content, me.action.skill).channel) return isSpending;
        if (waits) return isReady(content, me, spender);
        if (isSpending && !hasNeeds(content, me, spender)) {
            rounds.push(ticks.length);
            return false;
        }
        const size = getVesselSize(content, me) ?? 0;
        return isSpending || countResource(content, me) >= size * FULL;
    };
    for (let tick = 0; tick < seconds * TICK_RATE; tick++) {
        for (const { home, actor } of posts) {
            actor.position = { ...home };
            actor.health = ENDLESS;
        }
        me.position = { ...ORIGIN };
        me.health = getMaxHealth(content, me);
        if (!waits && routine === 'builder') emptyResource(content, me);
        if (!waits && routine === 'spender') fillResource(content, me);
        isSpending = choose();
        const input = {
            move: { x: 0, y: 0 },
            aim: { x: DISTANCE, y: 0 },
            skill: isSpending ? ('secondary' as const) : 0,
        };
        await simulation.step(new Map([[me.id, input]]));
        // Whatever they lost, also to what lasts, such as bleeding.
        ticks.push(sumUp(posts.map(({ actor }) => ENDLESS - actor.health)));
        isBuilding.push(!isSpending);
    }
    // Whole rounds, so that it doesn't matter where the fight ends.
    const [from = WARM_UP * TICK_RATE, to = ticks.length] =
        rounds.length > 1 ? [rounds[0]!, rounds.at(-1)!] : [];
    const counted = ticks.slice(from, to);
    return {
        average: (sumUp(counted) / counted.length) * TICK_RATE,
        bestSecond: findBest(ticks, TICK_RATE),
        bestFive: findBest(ticks, 5 * TICK_RATE) / 5,
        building: isBuilding.slice(from, to).filter(Boolean).length / counted.length,
    };
}
