import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../../tests/support/smallFight.ts';
import type { ActorDef, Content, SkillDef } from '../../sim/content.ts';
import { getUsedArea } from '../../sim/skills.ts';
import type { AttackShape } from './attackShapes.ts';
import { dash, DASH, sweep } from './attackShapes.ts';

const toSkill = (shape: AttackShape): SkillDef => ({
    // As long as the heavy attacks of players take, more or less.
    ...{ windup: 0.1, recovery: 0.4, moveFactor: 0.5, area: shape.area, followsAim: true },
    ...(shape.carries && { carries: shape.carries }),
    execute: (ctx) => shape.strike(ctx, 1, { onStruck: () => undefined }),
});
const [LANE, WIDE, PUSH] = [5, 1, 2];
const skills: Record<string, SkillDef> = {
    dash: toSkill(dash(LANE, WIDE)),
    sweep: toSkill(sweep(3, 160, PUSH)),
    slash: toSkill(sweep(3, 160)),
};
const fighter: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 },
    ...{ maxHealth: 100, skills: Object.keys(skills) },
};
const post: ActorDef = {
    ...{ team: 'monsters', radius: 0.4, moveSpeed: 0, acceleration: 1000, spreads: true },
    ...{ maxHealth: 100, skills: [] },
};
const actors: Content['actors'] = {
    ...{ fighter, post, quick: { ...fighter, stats: { haste: 37 } } },
    large: { ...fighter, stats: { areaOfEffect: 1 } },
    heavyPost: { ...post, heavy: true },
    boss: { ...post, heavy: true, pushedBy: 0 },
};
type Spot = readonly [x: number, y: number];

/** Uses it once, aimed so far ahead, and returns where everyone is before and after. */
async function use(
    skill: string,
    {
        by = 'fighter',
        aim = 9,
        spots = [],
        what = 'post',
        room,
    }: {
        by?: string;
        aim?: number;
        spots?: readonly Spot[];
        what?: string;
        room?: Content['room'];
    } = {},
) {
    const fight = createSmallFight({ actors, skills, ...(room && { room }) });
    const user = fight.spawn(by, [0, 0]);
    const posts = spots.map((spot) => fight.spawn(what, spot));
    const slot = Object.keys(skills).indexOf(skill);
    fight.control(user, (tick) => ({
        ...{ aim: { x: aim, y: 0 } },
        ...(tick === 0 && { skill: slot }),
    }));
    await fight.run(0.7);
    const used = fight.events.find((event) => event.type === 'skill');
    if (!used) throw new Error('It was never used');
    return { user, posts, area: getUsedArea(fight.content, used) };
}

describe('a dash', () => {
    it.each([
        ['fighter', DASH.leastAim + 0.1],
        ['fighter', 30],
        ['quick', 30],
    ])('of a %s who aims %f m away always goes as far', async (by, aim) => {
        const { user } = await use('dash', { by, aim });
        expect(user.position.x).toBeCloseTo(DASH.metres, 1);
        expect(user.position.y).toBeCloseTo(0);
    });

    it('goes further with more area, as many times as its lane gets longer', async () => {
        const { user, area } = await use('dash', { by: 'large' });
        expect(area.range).toBeGreaterThan(LANE);
        expect(user.position.x / DASH.metres).toBeCloseTo(area.range / LANE, 1);
    });

    it('hits the same lane without a step for whoever aims close by', async () => {
        const spots: Spot[] = [
            [1, 0],
            [LANE, 0],
            [3, 1.2],
        ];
        for (const [aim, goes] of [
            [DASH.leastAim - 0.1, 0],
            [9, DASH.metres],
        ] as const) {
            const { user, posts } = await use('dash', { aim, spots });
            expect(user.position.x).toBeCloseTo(goes, 1);
            expect(posts.map(({ health }) => health < 100)).toEqual([true, true, false]);
        }
    });

    it('goes through everyone, and moves nobody, also where it ends inside of them', async () => {
        const spots: Spot[] = [
            [1.5, 0],
            [DASH.metres, 0.1],
            [DASH.metres + 0.9, 0],
        ];
        const { posts, user } = await use('dash', { spots });
        expect(user.position.x).toBeCloseTo(DASH.metres, 1);
        expect(posts.map(({ position: { x, y } }) => [x, y])).toEqual(spots);
    });

    it('stops at a wall', async () => {
        const { user } = await use('dash', { room: { width: 5, height: 20 } });
        expect(user.position.x).toBeLessThanOrEqual(2.5 - fighter.radius + 0.01);
        expect(user.position.x).toBeGreaterThan(1.5);
    });

    it('gets wider rather than longer with more area', async () => {
        const { area } = await use('dash', { by: 'large' });
        const { range, width = 0 } = area;
        expect(range * width).toBeCloseTo(LANE * WIDE * 2, 6);
        expect(width / WIDE).toBeGreaterThan(range / LANE);
        expect(range / LANE).toBeLessThan(1.3);
    });
});

describe('a sweep', () => {
    /** How far it moved whoever stands there, away from its user. */
    const measurePush = async (skill: string, what: string, [x, y]: Spot) => {
        const { posts } = await use(skill, { what, spots: [[x, y]] });
        const { position, health } = posts[0]!;
        expect(health).toBeLessThan(100);
        return Math.hypot(position.x, position.y) - Math.hypot(x, y);
    };

    it('pushes everyone away from its user, on every side', async () => {
        for (const spot of [
            [2, 0],
            [1, 1.8],
            [1, -1.8],
        ] as const)
            expect(await measurePush('sweep', 'post', spot)).toBeCloseTo(PUSH, 1);
    });

    it('pushes heavy ones less, and those not at all whom nothing pushes', async () => {
        const heavy = await measurePush('sweep', 'heavyPost', [2, 0]);
        expect(heavy).toBeGreaterThan(0.2);
        expect(heavy).toBeLessThan(PUSH * 0.7);
        expect(await measurePush('sweep', 'boss', [2, 0])).toBeCloseTo(0);
    });

    it('pushes nobody unless it says so', async () => {
        expect(await measurePush('slash', 'post', [2, 0])).toBeCloseTo(0);
    });
});
