import { describe, expect, it } from 'vitest';
import { getSkillSpeed } from './actorStats.ts';
import type { Content } from './content.ts';
import { getCriticalChance, getCriticalDamage, getPointShare } from './statPoints.ts';
import { getStats } from './stats.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const content: Content = {
    room: { width: 20, height: 20 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
            skills: [],
            stats: {
                ...{ criticalChance: 0.05, criticalDamage: 0.5 },
                ...{ precision: 36, ferocity: 20, haste: 10 },
            },
        },
    },
    skills: {},
    // Level 11 begins at 10.
    levels: {
        thresholds: Array.from({ length: 20 }, (_, index) => index + 1),
        worth: { ordinary: 0, ranks: {} },
    },
};

const heroOf = (level?: number): Actor => {
    const hero = spawnActor(createWorld(), content, 'hero', { x: 0, y: 0 });
    if (level === undefined) delete hero.experience;
    else hero.experience = level - 1;
    return hero;
};

describe('points', () => {
    it('are 1% each at level 1 and without a level, and half of that ten levels later', () => {
        const shareOf = (level?: number) => {
            const hero = heroOf(level);
            return getPointShare(content, hero, getStats(content, hero).precision);
        };
        expect(shareOf(1)).toBeCloseTo(0.36, 10);
        expect(shareOf()).toBeCloseTo(0.36, 10);
        expect(shareOf(11)).toBeCloseTo(0.18, 10);
        expect(shareOf(21)).toBeCloseTo(0.09, 10);
    });

    it('come on top of what someone has by nature, which is the same at every level', () => {
        const criticalOf = (level: number) => {
            const hero = heroOf(level);
            const stats = getStats(content, hero);
            return [
                getCriticalChance(content, hero, stats),
                getCriticalDamage(content, hero, stats),
            ];
        };
        const [early, late] = [criticalOf(1), criticalOf(11)];
        expect(early[0]).toBeCloseTo(0.41, 10);
        expect(early[1]).toBeCloseTo(0.7, 10);
        expect(late[0]).toBeCloseTo(0.23, 10);
        expect(late[1]).toBeCloseTo(0.6, 10);
    });

    it('of haste make skills faster by their share', () => {
        expect(getSkillSpeed(content, heroOf(1), 'now')).toBeCloseTo(1.1, 10);
        expect(getSkillSpeed(content, heroOf(11), 'now')).toBeCloseTo(1.05, 10);
    });
});
