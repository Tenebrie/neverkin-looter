import type { AuctionDef } from '../../src/sim/auction.ts';
import { getAttackPrice } from '../../src/sim/auction.ts';
import type { ActorDef, Content } from '../../src/sim/content.ts';
import { getActorDefOfKind, getSkillDef } from '../../src/sim/content.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
import { touches } from '../../src/sim/area.ts';
import { createSimulation } from '../../src/sim/simulation.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';
import { strictHost } from './host.ts';

const target: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 },
    ...{ maxHealth: 1e6, skills: [] },
};

interface TriedHit {
    amount: number;
    /** When it landed, in seconds. */
    at: number;
    /** How long someone who stands there saw it coming, in seconds. 0 without any warning. */
    warned: number;
}

export interface TriedAttack {
    price: number;
    dealt: number;
    hits: TriedHit[];
    /** Whether it left anything on them. */
    hasMarks: boolean;
}

/** Every attack that monsters use themselves. */
export const listMonsterSkills = ({ actors }: Pick<Content, 'actors'>) =>
    Object.entries(actors).flatMap(([kind, { team, skills }]) =>
        team === 'monsters' ? skills.map((skill) => ({ kind, skill })) : [],
    );

/**
 * What one use of a skill does to someone who stands still, and what it costs. A charge goes on until the bite. Also of a
 * skill that the monster only gets from a buff, as if it were its own.
 */
export async function tryAttack(
    game: Content & { auction: AuctionDef },
    kind: string,
    skill: string,
    buffs: Record<string, number> = {},
): Promise<TriedAttack> {
    const def = getActorDefOfKind(game, kind);
    const skills = def.skills.includes(skill) ? def.skills : [...def.skills, skill];
    // Only what it does matters here, not what its user needs for it.
    const tried = { ...getSkillDef(game, skill) };
    delete tried.canUse;
    const { area, carries, values, windup, recovery, vfx } = tried;
    // Those that hurt by themselves are over then.
    const isCharge = carries !== undefined && !('dealsInAll' in tried) && !values?.['damage'];
    const content: Content = {
        ...game,
        actors: { ...game.actors, target, [kind]: { ...def, skills } },
        skills: { ...game.skills, [skill]: tried },
    };
    const world = createWorld(1);
    // Only what it costs matters here, not whose turn it is.
    world.auction = 'off';
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'target', { x: 0, y: 0 });
    // Where it attacks from: right in front of someone, or about where those stand who keep away.
    const monster = spawnActor(
        world,
        content,
        kind,
        { x: Math.min(6, area.range), y: 0 },
        { buffs },
    );
    monster.facing = Math.PI;
    const price = getAttackPrice(content, game.auction, monster, skill);
    const slot = skills.indexOf(skill);
    const hits: TriedHit[] = [];
    /** From when until when each warning on the ground was there where they stand. */
    const warnings: { from: number; until: number }[] = [];
    let isDone = false;
    for (let tick = 0; tick < Math.max(6, windup + recovery + 2) * TICK_RATE; tick++) {
        const aim = { ...hero.position };
        const isBiting = isCharge && !monster.action && tick > 0 && !isDone;
        const use = tick === 0 ? { skill: slot } : isBiting ? { skill: 0 } : {};
        if (isBiting) isDone = true;
        const still = { move: { x: 0, y: 0 }, aim };
        const inputs = new Map([
            [hero.id, still],
            // Standing still, as those that dance would come closer.
            [monster.id, { ...still, ...use }],
        ]);
        for (const event of await simulation.step(inputs)) {
            if (event.type === 'telegraph' && event.source === monster.id) {
                const { position, radius, slice, seconds, variant = '', follow } = event;
                const { facing, arc } = slice ?? { facing: 0, arc: Math.PI * 2 };
                const isOnThem = touches(
                    { position, facing, arc, range: radius },
                    hero.position,
                    0.5,
                );
                const isSudden = vfx?.variants?.[variant]?.isSudden ?? vfx?.isSudden;
                if (!isSudden && (follow === hero.id || isOnThem))
                    warnings.push({ from: tick, until: tick + seconds * TICK_RATE });
            }
            // Whoever it calls for pays for their own attacks.
            if (event.type !== 'hit' || event.target !== hero.id) continue;
            if (event.source !== monster.id || event.cause) continue;
            /** That of what landed now, of those that are over, the last. */
            const landing = warnings.filter(({ until }) => Math.abs(until - tick) <= 2);
            const from =
                landing.length > 0
                    ? Math.max(...landing.map((one) => one.from))
                    : vfx?.windup === 'area'
                      ? 0
                      : tick;
            hits.push({
                ...{ amount: event.amount, at: tick / TICK_RATE },
                warned: (tick - from) / TICK_RATE,
            });
        }
    }
    return {
        ...{ price, hits, hasMarks: Object.keys(hero.buffs).length > 0 },
        dealt: hits.reduce((sum, { amount }) => sum + amount, 0),
    };
}
