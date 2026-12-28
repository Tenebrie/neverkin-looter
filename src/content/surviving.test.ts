import { describe, expect, it } from 'vitest';
import { listMonsterSkills } from '../../tests/support/tryAttack.ts';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth } from '../sim/actorStats.ts';
import type { ActorDef, BuffDef, Content } from '../sim/api.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { eliteBuffs } from './eliteModifiers.ts';
import { content } from './gameContent.ts';
import { rift } from './riftContent.ts';

const HIGHEST = 20;
const LEVELS = Array.from({ length: HIGHEST }, (_, index) => index + 1);
const still = { x: 0, y: 0 };
/** Right in front of someone, where all of a fan hits. */
const CLOSE = 1.2;
/** What one use may take of all health, with a little to spare. */
const MOST = 0.95;

/** What is left of a storm that has struck, so that it strikes once. */
const { casts: storm, ...calm } = eliteBuffs.stormbound as BuffDef;
/** The game with as many levels as the rule is for, one for each point of experience. */
const game: Content = {
    ...content,
    levels: { ...content.levels, thresholds: LEVELS.slice(1).map((level) => level - 1) },
    buffs: { ...content.buffs, calm },
};

/** What monsters do themselves, but for bosses, and what elite modifiers do for any of them. */
const own = listMonsterSkills(content).filter(
    ({ kind }) => (content.actors as Record<string, ActorDef>)[kind]?.title === undefined,
);
interface Use {
    kind: string;
    skill: string;
    level: number;
    rank?: 'magic' | 'rare';
    difficulty?: 'normal' | 'hard';
}

/** Someone naked, whose body has the least health there is. */
function spawnNaked(world: ReturnType<typeof createWorld>, level: number): Actor {
    const hero = spawnActor(world, game, 'hexdealer', { x: 0, y: 0 }, { body: 'human' });
    hero.inventory = { bag: [], worn: {} };
    hero.experience = level - 1;
    hero.health = getMaxHealth(game, hero);
    return hero;
}

/** The part of their health that one use takes from someone naked who stands still, with all that it leaves on them. */
async function use(
    { kind, skill, level, rank, difficulty = 'normal' }: Use,
    { seed = 1, away }: { seed?: number; away?: number } = {},
): Promise<number> {
    const world = createWorld(seed);
    world.auction = 'off';
    const def = (game.actors as Record<string, ActorDef>)[kind]!;
    const skills = def.skills.includes(skill) ? def.skills : [...def.skills, skill];
    // Only what it does matters here, not what its user needs for it.
    const tried = { ...(game.skills as Record<string, Content['skills'][string]>)[skill]! };
    delete tried.canUse;
    const played: Content = {
        ...game,
        actors: { ...game.actors, [kind]: { ...def, skills } },
        skills: { ...game.skills, [skill]: tried },
    };
    const simulation = createSimulation(played, world, strictHost);
    const hero = spawnNaked(world, level);
    const isDeadly = skill === 'volatileBurst';
    const isStorm = skill === storm?.skill;
    // Where it strikes goes by the time.
    world.tick = seed * 1000;
    const buffs = {
        ...rift.getCrowdBuffs(1, level, difficulty),
        ...(rank && { [rank]: 1 }),
        ...(isStorm && { stormbound: 1 }),
        ...(isDeadly && { volatile: 1 }),
    };
    const x = away ?? Math.min(isDeadly ? 1 : 6, tried.area.range);
    const monster = spawnActor(world, played, kind, { x, y: 0 }, { buffs });
    monster.facing = Math.PI;
    // It goes off as its user dies.
    if (isDeadly) simulation.interventions.kill(monster, hero);
    const { carries, values, windup, recovery } = tried;
    const isCharge = carries !== undefined && !('dealsInAll' in tried) && !values?.damage;
    let hasBitten = false;
    let lost = 0;
    // They are healed all the time, so that it shows by how much it would be too much.
    const full = hero.health;
    const seconds = windup + recovery + 5;
    for (let tick = 0; tick < seconds * 60; tick++) {
        const isBiting: boolean = isCharge && tick > 0 && !monster.action && !hasBitten;
        hasBitten ||= isBiting;
        const pressed =
            isDeadly || isStorm
                ? {}
                : tick === 0
                  ? { skill: skills.indexOf(skill) }
                  : isBiting
                    ? { skill: 0 }
                    : {};
        const idle = { move: still, aim: { ...hero.position } };
        const events = await simulation.step(
            new Map([
                [hero.id, idle],
                [monster.id, { ...idle, ...pressed }],
            ]),
        );
        if (isStorm && events.some(({ type }) => type === 'telegraph')) {
            const { stormbound, ...rest } = monster.buffs;
            if (stormbound) monster.buffs = { ...rest, calm: stormbound };
        }
        lost += full - hero.health;
        hero.health = full;
    }
    return lost / full;
}

describe('someone naked', () => {
    it.each([
        ['human', [100, 187, 373]],
        ['cervitaur', [140, 261, 522]],
    ])('has as much more health as monsters deal: a %s', (body, expected) => {
        const kind = body === 'human' ? 'hexdealer' : 'warden';
        const world = createWorld(1);
        const health = [1, 10, 20].map((level) => {
            const hero = spawnActor(world, game, kind, { x: 0, y: 0 }, { body });
            hero.inventory = { bag: [], worn: {} };
            hero.experience = level - 1;
            return Math.round(getMaxHealth(game, hero));
        });
        expect(health).toEqual(expected);
    });

    const skills = [...own, { kind: 'grunt', skill: 'volatileBurst' }];
    it.each(skills)(
        'survives one use in a rift of their level, from a rare one on Hard: $skill of a $kind',
        async ({ kind, skill }) => {
            const how = { kind, skill, rank: 'rare', difficulty: 'hard' } as const;
            for (const level of LEVELS)
                for (const away of [undefined, CLOSE]) {
                    const taken = await use({ ...how, level }, { ...(away && { away }) });
                    expect(taken, `at level ${level}, ${away ?? 'far'}`).toBeLessThan(MOST);
                }
        },
    );

    it('survives a strike of a storm, but not always two at once', async () => {
        const how = { kind: 'grunt', skill: 'stormStrikes', rank: 'rare', level: 10 } as const;
        const takes: number[] = [];
        for (let seed = 1; seed <= 40; seed++)
            takes.push(await use({ ...how, difficulty: 'hard' }, { seed, away: CLOSE }));
        const [most = 0, ...others] = [...new Set(takes.map((one) => one.toFixed(2)))]
            .map(Number)
            .sort((a, b) => b - a);
        expect(Math.max(...others)).toBeLessThan(MOST);
        // The one exception, which is up to the user. Once it is gone, a storm belongs with the others above.
        expect(most).toBeGreaterThan(1);
        expect(most).toBeLessThan(1.5);
    });
});
