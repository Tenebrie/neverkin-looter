import { expect, it } from 'vitest';
import { getTownWays } from '../client/townWays.ts';
import { createWalkToGoal, getEntityDestination } from '../client/walkToGoal.ts';
import { getActorDef } from '../sim/content.ts';
import { findUsable, getEntityDef, getTalk, isClickable } from '../sim/entities.ts';
import { createGround } from '../sim/ground.ts';
import { moveActor } from '../sim/movement.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

/** These try every spot in town, which takes a while on a busy machine, in milliseconds. */
const EXHAUSTIVE = 20_000;

const clickable = (content.room.entities ?? []).filter(({ kind }) => isClickable(content, kind));

it.each(clickable)('a click walks from the start to where one can use the $kind', (person) => {
    const world = createWorld();
    const ground = createGround(content, { rift: null, plainEntities: [] });
    const player = spawnActor(world, content, 'player', { x: 0, y: 0 });
    const def = getActorDef(content, player);
    const { reach = 0 } = getEntityDef(content, person.kind);
    const walk = createWalkToGoal(() => getEntityDestination({ id: 0, ...person }, reach));
    walk.start('there');
    let last: ReturnType<typeof walk.step>;
    for (let tick = 0; tick < 3000 && last?.type !== 'arrive' && last?.type !== 'giveUp'; tick++) {
        last = walk.step(player, ground, def.radius);
        if (last?.type === 'walk') moveActor(player, last.move, def, ground);
    }
    expect(last?.type).toBe('arrive');
});

it('has whoever minds something stand in town, and talk', () => {
    const kinds = (content.room.entities ?? []).map(({ kind }) => kind);
    const minders = kinds.flatMap((kind) => {
        const def = content.entities[kind as keyof typeof content.entities];
        return 'mindedBy' in def ? [def.mindedBy] : [];
    });
    expect(minders).toEqual(['technician']);
    for (const kind of minders) {
        expect(kinds).toContain(kind);
        expect(getTalk(getEntityDef(content, kind))).toBeDefined();
    }
});

it('uses the conduit rather than talking to whoever works at it', () => {
    const plainEntities = (content.room.entities ?? []).map((one, id) => ({ ...one, id }));
    const [conduit, technician] = ['riftstone', 'technician'].map((kind) => {
        const found = plainEntities.find((one) => one.kind === kind);
        if (!found) throw new Error(`No ${kind}`);
        return found;
    });
    const player = { id: -1, position: technician?.position ?? { x: 0, y: 0 } };
    const used = findUsable(content, { plainEntities, actors: [] }, player);
    expect(used?.entity.id).toBe(conduit?.id);
});

const portal = content.rift?.portal;
if (!portal) throw new Error('No portal');
it.each([
    { town: 'with no rift', added: [] },
    { town: 'around the portal of an open rift', added: [portal] },
])(
    'finds a way to everyone from wherever one can walk to in town, $town',
    ({ added }) => {
        const plainEntities = [...(content.room.entities ?? []), ...added].map((one, id) => ({
            ...{ ...one, id },
        }));
        const ground = createGround(content, { rift: null, plainEntities });
        const { width, height } = content.room;
        const stuck: string[] = [];
        let count = 0;
        for (const [index, { kind, position }] of clickable.entries()) {
            const { reach = 0 } = getEntityDef(content, kind);
            const destination = getEntityDestination({ id: 0, kind, position }, reach);
            // Another part of the grid for everyone, which together is all of it.
            const [startX, startY] = [index % 3, Math.floor(index / 3)].map((at) => at * 4);
            for (let x = -width / 2 + (startX ?? 0); x < width / 2; x += 12)
                for (let y = -height / 2 + (startY ?? 0); y < height / 2; y += 12) {
                    if (!ground.isOpen({ x, y })) continue;
                    const player = spawnActor(createWorld(), content, 'player', { x, y });
                    const def = getActorDef(content, player);
                    player.position = ground.findSpot({ x, y }, def.radius);
                    // Some gaps between houses are walled in, so nobody ever gets there.
                    const start = { position: { x: 0, y: 0 }, reach: 1 };
                    const ways = getTownWays(ground, def.radius);
                    if (ways.trace(player.position, start).length === 0) continue;
                    // Whoever stands in the portal has been through it already.
                    if (ground.isTouching(player.position, 0)) continue;
                    count++;
                    const walk = createWalkToGoal(() => destination);
                    walk.start('there');
                    let last: ReturnType<typeof walk.step>;
                    for (let tick = 0; tick < 1500; tick++) {
                        last = walk.step(player, ground, def.radius);
                        if (last?.type !== 'walk') break;
                        moveActor(player, last.move, def, ground);
                        if (ground.isTouching(player.position, 0)) break;
                    }
                    if (last?.type !== 'arrive') stuck.push(`${kind} from ${x}, ${y}`);
                }
        }
        expect(stuck).toEqual([]);
        // Enough of the town for that to mean something.
        expect(count).toBeGreaterThan(50);
    },
    EXHAUSTIVE,
);
