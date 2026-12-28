import { getMaxHealth } from '../../sim/actorStats.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getSkillDef, isPlayer } from '../../sim/content.ts';
import { fitsSlot, getItemDef } from '../../sim/items.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createGroundSource } from '../../sim/ground.ts';
import { createRng } from '../../sim/rng.ts';
import type { Host } from '../../sim/simulation.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { Actor, World } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { Build } from '../expectedCurve.ts';
import { startLife } from './measureLife.ts';
import type { RiftSurvey } from './riftHaul.ts';
import type { Attention } from './riftPlayer.ts';
import { createRiftPlayer } from './riftPlayer.ts';

// How dangerous a rift is: people who have cleared every rift below play it to its end, and everything that hurts them
// is written down.

export interface DangerSetup {
    rift: number;
    difficulty: string;
    /** The class of each player. */
    kinds: readonly string[];
    build: Build;
    seed: number;
    attention: Attention;
    /** Kinds of clothes that they wear instead of their own, whose affixes these get. */
    clothes?: readonly string[];
}

export interface SufferedHit {
    /** Of the player's health, as a share. */
    share: number;
    /** What dealt it, if anyone knows. */
    skill: string;
    isWarned: boolean;
    kind: string;
}

/** What one player went through. */
export interface Suffering {
    kind: string;
    level: number;
    maxHealth: number;
    hits: SufferedHit[];
    deaths: number;
    /** How often their health went below `CLOSE`, after it was above `SAFE`. */
    closeCalls: number;
    /** The shares of the time that they were at full health, and in a fight. */
    atFullHealth: number;
    minutes: number;
    fightMinutes: number;
}

export interface RiftDanger {
    /** How often each skill was used by someone awake, or by what is on them. */
    attacks: Record<string, number>;
    warnedAttacks: number;
    isCleared: boolean;
    players: Suffering[];
}

/** Below this share of their health someone has a close call, which is over once they are above `SAFE`. */
export const CLOSE = 0.35;
const SAFE = 0.5;
/** Longer than this, a rift is given up, in minutes. */
const LONGEST = 14;
/** After so long without a hit on any monster, whoever can't get there is taken there, in seconds. */
const STUCK = 25;
/** Added to the ids of what someone found before, so that nothing in the rift has the same. */
const FOUND_BEFORE = 1e6;
/** Ids of clothes for slots that had none, far from any others. */
let lastClothes = 1e9;

/** Whether players are warned of a skill that hurts them. */
export function isWarnedOf(content: Content, name: string): boolean {
    const def = getSkillDef(content, name);
    return (
        def.vfx?.isSudden !== true &&
        ((def.values?.damage ?? 0) > 0 || def.dealsInAll !== undefined)
    );
}

/** Has someone wear these clothes wherever they fit, with the affixes of what was there. */
function changeClothes(content: Content, actor: Actor, clothes: readonly string[]): void {
    const { inventory } = actor;
    if (!inventory) return;
    const worn = { ...inventory.worn };
    for (const slot of getActorDef(content, actor).body?.slots ?? []) {
        const kind = clothes.find((one) => fitsSlot(getItemDef(content, one), slot));
        if (kind === undefined) continue;
        worn[slot.name] = { ...(worn[slot.name] ?? { id: ++lastClothes }), kind };
    }
    actor.inventory = { ...inventory, worn };
}

/** Someone of the level of a rift, who has cleared rifts of their own level until then, and wears the best of them. */
function arrive(
    content: Content,
    world: World,
    {
        kind,
        build,
        rift,
        seed,
        clothes,
    }: Pick<DangerSetup, 'build' | 'rift' | 'seed' | 'clothes'> & { kind: string },
    surveys: readonly (readonly RiftSurvey[])[],
): Actor {
    const life = startLife(content, { kind, build, seed }, surveys);
    for (let level = 1; level < rift; level++) {
        life.reach(level);
        life.clearLevel(level);
    }
    life.reach(rift);
    const { inventory, experience } = life.actor;
    const actor = spawnActor(world, content, kind, { x: 0, y: 6 });
    if (experience !== undefined) actor.experience = experience;
    if (inventory)
        actor.inventory = {
            ...inventory,
            worn: Object.fromEntries(
                Object.entries(inventory.worn).map(([slot, item]) => [
                    slot,
                    { ...item, id: item.id + FOUND_BEFORE * (actor.id + 1) },
                ]),
            ),
        };
    if (clothes) changeClothes(content, actor, clothes);
    actor.health = getMaxHealth(content, actor);
    return actor;
}

export async function measureRiftDanger(
    content: Content,
    { rift, difficulty, kinds, build, seed, attention, clothes }: DangerSetup,
    surveys: readonly (readonly RiftSurvey[])[],
    host: Host,
): Promise<RiftDanger> {
    const world = createWorld(seed);
    const simulation = createSimulation(content, world, host);
    const actors = kinds.map((kind, index) =>
        arrive(
            content,
            world,
            { kind, build, rift, seed: seed * 10 + index, ...(clothes && { clothes }) },
            surveys,
        ),
    );
    const [first, ...others] = actors;
    if (!first) throw new Error('Nobody to play the rift');
    simulation.interventions.openRift(first, rift, undefined, difficulty);
    for (const other of others) simulation.interventions.send(other, first.position);
    const groundFor = createGroundSource(content);
    const rng = createRng(seed + 5);
    const minds = actors.map((actor, index) =>
        createRiftPlayer(content, world, actor, rng, attention, index > 0 ? first : undefined),
    );
    const told = actors.map((actor) => ({
        actor,
        ...{ hits: [] as SufferedHit[], deaths: 0, closeCalls: 0 },
        ...{ isClose: false, isDead: false, full: 0, ticks: 0, fighting: 0 },
        level: rift,
        maxHealth: getMaxHealth(content, actor),
    }));
    const attacks: Record<string, number> = {};
    let warnedAttacks = 0;
    const lastSkills = new Map<number, string>();
    const kindsOf = new Map<number, string>();
    const counted = new Set<string>();
    let lastProgress = 0;
    const count = (skill: string) => {
        attacks[skill] = (attacks[skill] ?? 0) + 1;
        if (isWarnedOf(content, skill)) warnedAttacks++;
    };

    const note = (events: readonly SimEvent[]) => {
        /** What went off in this tick, by whom. */
        const blasts = new Map<number, string>();
        for (const event of events) {
            if (event.type === 'skill' && kindsOf.has(event.actor)) {
                lastSkills.set(event.actor, event.skill);
                count(event.skill);
            }
            if (event.type === 'telegraph' && event.skill && kindsOf.has(event.source)) {
                const key = `${event.source} ${event.ability}`;
                // Those that nobody used themselves, such as what goes off when someone dies.
                if (lastSkills.get(event.source) !== event.skill && !counted.has(key)) {
                    counted.add(key);
                    count(event.skill);
                }
            }
            if (event.type === 'explosion' && event.skill) blasts.set(event.source, event.skill);
            if (event.type !== 'hit') continue;
            const suffering = told.find(({ actor }) => actor.id === event.target);
            const kind = kindsOf.get(event.source);
            if (!suffering) {
                lastProgress = world.tick;
                continue;
            }
            if (kind === undefined || event.amount <= (event.shielded ?? 0)) continue;
            const skill = blasts.get(event.source) ?? lastSkills.get(event.source) ?? '';
            const lost = event.amount - (event.shielded ?? 0);
            suffering.hits.push({
                ...{ share: lost / getMaxHealth(content, suffering.actor), skill, kind },
                isWarned:
                    event.cause === undefined &&
                    skill in content.skills &&
                    isWarnedOf(content, skill),
            });
        }
    };

    const isEnemy = (actor: Actor) =>
        !isPlayer(content, actor) && getActorDef(content, actor).team === 'monsters';
    let isCleared = false;
    for (let tick = 0; tick < LONGEST * 60 * TICK_RATE && !isCleared; tick++) {
        const ground = groundFor(world);
        const enemies = world.actors.filter(isEnemy);
        for (const { id, kind } of enemies) kindsOf.set(id, kind);
        const inputs = new Map(
            actors.map((actor, index) => [actor.id, minds[index]!.decide(ground)] as const),
        );
        const events = await simulation.step(inputs);
        for (const mind of minds) mind.watch(events);
        note(events);
        isCleared = world.rift?.completedAt !== undefined;
        for (const one of told) {
            const left = one.actor.health / getMaxHealth(content, one.actor);
            one.ticks++;
            if (left >= 0.995) one.full++;
            const isNear = ({ asleep, position }: Actor) =>
                !asleep &&
                Math.hypot(position.x - one.actor.position.x, position.y - one.actor.position.y) <
                    14;
            if (enemies.some(isNear)) one.fighting++;
            if (left <= 0 && !one.isDead) one.deaths++;
            one.isDead = left <= 0;
            if (left > 0 && left < CLOSE && !one.isClose) {
                one.closeCalls++;
                one.isClose = true;
            }
            if (left > SAFE) one.isClose = false;
        }
        if (world.tick - lastProgress > STUCK * TICK_RATE) {
            lastProgress = world.tick;
            const [next] = enemies.filter(
                (one) => getActorDef(content, one).title === undefined && one.health > 0,
            );
            if (next)
                for (const actor of actors) simulation.interventions.send(actor, next.position);
            else simulation.interventions.sendToBoss(first);
        }
    }
    return {
        ...{ attacks, warnedAttacks, isCleared },
        players: told.map(
            ({ actor, hits, deaths, closeCalls, full, ticks, fighting, ...rest }) => ({
                ...rest,
                ...{ kind: actor.kind, hits, deaths, closeCalls },
                atFullHealth: full / ticks,
                minutes: ticks / TICK_RATE / 60,
                fightMinutes: fighting / TICK_RATE / 60,
            }),
        ),
    };
}
