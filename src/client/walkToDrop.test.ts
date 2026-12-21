import { describe, expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import { createGround } from '../sim/ground.ts';
import type { ItemDrop } from '../sim/loot.ts';
import type { Vec2 } from '../sim/world.ts';
import type { DropWalkStep } from './walkToDrop.ts';
import { createWalkToDrop } from './walkToDrop.ts';

const content: Content = { room: { width: 40, height: 40 }, actors: {}, skills: {} };
const town = createGround(content, { rift: null, plainEntities: [] });
const dropAt = (id: number, position: Vec2): ItemDrop => ({
    id,
    item: { id, kind: 'boots' },
    position,
    from: position,
    droppedAt: 0,
});
const drops = [dropAt(7, { x: 6, y: 0 })];

/** Walks a player along each tick, at a fixed speed, until the walk says otherwise. */
function walk(steps: (DropWalkStep | undefined)[], next: () => DropWalkStep | undefined) {
    for (let i = 0; i < 200; i++) {
        const step = next();
        steps.push(step);
        if (step?.type !== 'walk') return step;
    }
    return undefined;
}

describe('walking to an item', () => {
    it('heads for it and picks it up on arrival', () => {
        const walker = createWalkToDrop();
        const player = { position: { x: 0, y: 0 }, health: 1 };
        walker.start(7, true);
        const steps: (DropWalkStep | undefined)[] = [];
        const last = walk(steps, () => {
            const step = walker.step(player, drops, town, 0.5);
            if (step?.type === 'walk') {
                player.position.x += step.move.x * 0.25;
                player.position.y += step.move.y * 0.25;
            }
            return step;
        });
        expect(steps[0]).toEqual({ type: 'walk', move: { x: 1, y: 0 } });
        expect(last).toEqual({ type: 'arrive', drop: 7, toHand: true });
        expect(player.position.x).toBe(5);
        expect(walker.step(player, drops, town, 0.5)).toBeUndefined();
    });

    it('stops when cancelled, or when the item is gone', () => {
        const walker = createWalkToDrop();
        const player = { position: { x: 0, y: 0 }, health: 1 };
        walker.start(7, false);
        walker.cancel();
        expect(walker.step(player, drops, town, 0.5)).toBeUndefined();
        walker.start(7, false);
        expect(walker.step(player, [], town, 0.5)).toBeUndefined();
        expect(walker.step(player, drops, town, 0.5)).toBeUndefined();
    });

    it('gives up when it makes no headway', () => {
        const walker = createWalkToDrop();
        const player = { position: { x: 0, y: 0 }, health: 1 };
        walker.start(7, false);
        const last = walk([], () => walker.step(player, drops, town, 0.5));
        expect(last).toEqual({ type: 'giveUp' });
    });

    it('walks around walls in a dungeon', () => {
        const dungeon = {
            origin: { x: 1000, y: 1000 },
            cell: 2,
            rows: ['#######', '#..#..#', '#..#..#', '#.....#', '#######'],
            entrance: { x: 1003, y: 1003 },
        };
        const ground = createGround(content, { rift: { dungeon, props: [] }, plainEntities: [] });
        const behind = [dropAt(8, { x: 1010, y: 1003 })];
        const walker = createWalkToDrop();
        const player = { position: { x: 1004, y: 1003 }, health: 1 };
        walker.start(8, false);
        const step = walker.step(player, behind, ground, 0.5);
        expect(step?.type).toBe('walk');
        // Down towards the gap first, not straight into the wall.
        if (step?.type === 'walk') expect(step.move.y).toBeGreaterThan(0.5);
    });
});
