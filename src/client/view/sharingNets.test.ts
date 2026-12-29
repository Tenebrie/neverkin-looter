import { describe, expect, it } from 'vitest';
import type { Content } from '../../sim/content.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { findSharedWay, findSharingNets, joinAll } from './sharingNets.ts';

const theme = { hot: 0, main: 1, deep: 2 };
const base = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 100, skills: [] };
const content: Content = {
    room: { width: 100, height: 100 },
    skills: {},
    actors: { rat: { ...base, team: 'monsters' }, hero: { ...base, team: 'players' } },
    buffs: { linked: { seconds: 5, theme, sharesHits: { within: 10 } }, wet: { seconds: 5 } },
};
const at = (x: number, y = 0) => ({ x, y });

function meet(spots: readonly number[], buffs: Record<string, number> = { linked: 1 }) {
    const world = createWorld(1);
    return spots.map((x) => spawnActor(world, content, 'rat', at(x), { buffs }));
}

describe('a net', () => {
    it('joins everyone to whoever is closest, with one line fewer than there are of them', () => {
        const lines = joinAll([at(0), at(6), at(2), at(4)], 10);
        const joined = lines.map((line) => line.toSorted().join());
        expect(joined.toSorted()).toEqual(['0,2', '1,3', '2,3']);
        const many = Array.from({ length: 30 }, (_, i) => at((i * 7) % 11, (i * 5) % 9));
        expect(joinAll(many, 10)).toHaveLength(29);
        expect(joinAll([], 10)).toEqual([]);
        expect(joinAll([at(0)], 10)).toEqual([]);
    });

    it('is another one for those who are too far away', () => {
        const lines = joinAll([at(0), at(3), at(20), at(23)], 10);
        expect(lines.map((line) => line.toSorted().join()).toSorted()).toEqual(['0,1', '2,3']);
    });

    it('has only those in it who are alive, share hits, and are on the same side', () => {
        const [first, second, dead] = meet([0, 2, 4]);
        const [wet] = meet([6], { wet: 1 });
        const world = createWorld(1);
        const hero = spawnActor(world, content, 'hero', at(1), { buffs: { linked: 1 } });
        dead!.health = 0;
        const nets = findSharingNets(content, [first!, second!, dead!, wet!, hero]);
        expect(nets.map(({ members }) => members)).toEqual([[first, second], [hero]]);
        expect(nets[0]?.theme).toBe(theme);
    });
});

describe('the way of a shared hit', () => {
    it('goes along the lines, and takes longer the further it is, up to a limit', () => {
        const rats = meet([0, 4, 8, 12, 16, 20]).map((rat, id) => ({ ...rat, id }));
        const nets = findSharingNets(content, rats);
        const ways = [1, 2, 5].map((id) => findSharedWay(nets, rats[0], id));
        expect(ways.map((way) => way?.last?.id)).toEqual([0, 1, 4]);
        const [near = NaN, further = NaN, far = NaN] = ways.map((way) => way?.seconds);
        expect(near).toBeLessThan(further);
        expect(further).toBeLessThan(far);
        expect(far).toBeLessThanOrEqual(0.15);
    });

    it('is straight from someone who died of the hit, and none to someone without a part in it', () => {
        const [first, second] = meet([0, 4]).map((rat, id) => ({ ...rat, id }));
        const nets = findSharingNets(content, [second!]);
        expect(findSharedWay(nets, { ...first!, health: 0 }, 1)?.last?.id).toBe(0);
        expect(findSharedWay(nets, undefined, 1)).toMatchObject({ last: undefined, seconds: 0 });
        expect(findSharedWay(nets, first, 7)).toBeUndefined();
    });
});
