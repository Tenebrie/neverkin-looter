import { toTicks } from './config.ts';
import type { Content, RoomDef } from './content.ts';
import { getActorDef, getActorDefOfKind } from './content.ts';
import type { Ground } from './ground.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import type { Vec2, World } from './world.ts';
import { spawnActor } from './world.ts';

const MAX_ATTEMPTS = 10;

export function updateSpawner(world: World, content: Content, ground: Ground): void {
    const { spawner, room } = content;
    if (!spawner) return;
    if (world.spawnIn > 0) world.spawnIn--;
    if (world.spawnIn > 0) return;
    if (world.actors.filter(({ kind }) => kind === spawner.kind).length >= spawner.limit) return;

    const players = world.actors.filter((actor) => getActorDef(content, actor).team === 'players');
    const { radius } = getActorDefOfKind(content, spawner.kind);
    const isClear = (point: Vec2) =>
        players.every(
            ({ position }) =>
                Math.hypot(position.x - point.x, position.y - point.y) >= spawner.minDistance,
        );

    const pick = () => ground.findSpot(pointOnEdge(world.rng, room, radius), radius);
    let point = pick();
    for (let i = 1; i < MAX_ATTEMPTS && !isClear(point); i++) {
        point = pick();
    }
    spawnActor(world, content, spawner.kind, point);
    world.spawnIn = toTicks(spawner.interval);
}

function pointOnEdge(rng: Rng, room: RoomDef, inset: number): Vec2 {
    const x = room.width / 2 - inset;
    const y = room.height / 2 - inset;
    const side = getNextFloat(rng) < 0.5 ? -1 : 1;
    const along = getNextFloat(rng) * 2 - 1;
    return getNextFloat(rng) < 0.5 ? { x: side * x, y: along * y } : { x: along * x, y: side * y };
}
