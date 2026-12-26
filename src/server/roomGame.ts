import type { Connection } from '../net/connection.ts';
import type { RoomControl, RoomGameState, ShownCharacter, ShownRoom } from '../net/roomChanges.ts';
import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { RiftRoom } from '../content/riftContent.ts';
import { getMaxHealth, getRadius } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { isPlayer } from '../sim/content.ts';
import { getCarvedPosition, getDrawnPosition, isInside } from '../sim/dungeon.ts';
import { removeEntities, spawnEntity } from '../sim/entities.ts';
import { createGroundSource } from '../sim/ground.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createMonsterPlacer } from '../sim/rift.ts';
import type { Rng } from '../sim/rng.ts';
import { createRng } from '../sim/rng.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import type { Simulation } from '../sim/simulation.ts';
import type { Actor, Vec2, World } from '../sim/world.ts';
import type { Monitor } from './game.ts';
import { createGame } from './game.ts';
import { keepTicking } from './gameClock.ts';
import { readIdentity } from './webSocketServer.ts';

// The game that the rift workshop shows beside the drawing: a world for one page, which has nothing but the room, and is
// gone with the page. Nothing of it is saved.

/** Who and what is in a room of this place, as `generateRoom` in the content. Undefined if nobody could stand there. */
export type GenerateRoom = (
    rng: Rng,
    place: string,
    drawn: { plan: RoomPlan; at: ShownRoom['at']; space: number },
    level: number,
) => RiftRoom | undefined;

/** The page hears where the character is once in so many ticks, and moves its marker smoothly in between. */
const TELL_TICKS = 3;
/** Finer than a pixel of the drawing. */
const round = (value: number) => Math.round(value * 100) / 100;

/** How far someone may be pushed, in metres, by what they only touch. */
const TOUCH = 0.001;

/** The game's content without a town, where monsters sleep until they are woken or hurt. */
const toRoomContent = (content: Content, level: number): Content => ({
    ...content,
    room: { ...content.room, actors: [], entities: [] },
    actors: Object.fromEntries(
        Object.entries(content.actors).map(([kind, def]) => [kind, { ...def, wakeDistance: 0 }]),
    ),
    ...(content.levels && { levels: { ...content.levels, start: level } }),
});

export function createRoomGame(
    gameContent: Content,
    generate: GenerateRoom,
    first: ShownRoom,
    {
        monitor,
        onState,
        newSeed = Date.now,
    }: {
        monitor?: Monitor;
        onState: (state: RoomGameState) => void;
        newSeed?: () => number;
    },
) {
    const content = toRoomContent(gameContent, first.level);
    const game = createGame(content, first.class, newSeed, {}, monitor, undefined, {});
    const groundFor = createGroundSource(content);
    let shown = first;
    /** The same as long as the same monsters are to be there. */
    let seed = newSeed();
    const furnish = () =>
        generate(
            createRng(seed),
            shown.place,
            { plan: shown.plan, at: shown.at, space: DRAWING_SPACE },
            shown.riftLevel,
        );
    let room = furnish();
    /** What was last put in place, and where. */
    let settled: { world: World; room: RiftRoom } | undefined;
    /** The level that the player was last given. Others may come from what they kill. */
    let givenLevel = first.level;
    let wasDead = false;
    let told: RoomGameState = { areAwake: false, character: null };
    let sinceTold = 0;

    const isInRoom = ({ position }: Actor, { rift }: World) =>
        rift !== null && isInside(rift.dungeon, position);
    const listPlayers = ({ actors }: World) => actors.filter((actor) => isPlayer(content, actor));
    const listMonsters = ({ actors }: World) => actors.filter((actor) => !isPlayer(content, actor));

    const goToEntrance = ({ interventions, world }: Simulation) => {
        for (const player of listPlayers(world))
            if (world.rift) interventions.send(player, world.rift.dungeon.entrance);
    };

    /** Makes the world the room as it is drawn now. Whoever walks there stays where they are, if they can. */
    const settle = (simulation: Simulation, now: RiftRoom) => {
        const { world } = simulation;
        for (const { id } of listMonsters(world)) simulation.removeActor(id);
        removeEntities(world, () => true);
        world.drops = [];
        for (const entity of now.entities ?? []) spawnEntity(world, entity);
        world.rift = {
            ...{ dungeon: now.dungeon, props: now.props, tileset: shown.place },
            ...{ level: shown.riftLevel, openedAt: world.rift?.openedAt ?? world.tick },
        };
        now.monsters.forEach(createMonsterPlacer(world, content));
        const ground = groundFor(world);
        for (const player of listPlayers(world))
            if (!isInRoom(player, world) || !ground.isOpen(player.position))
                simulation.interventions.send(player, now.dungeon.entrance);
        // Large ones, or those next to a wall, may not quite fit where they were put.
        for (const actor of world.actors) ground.confine(actor, getRadius(content, actor));
        settled = { world, room: now };
    };

    /** Puts whoever walks there at a place on the drawing area, unless that is no floor, or something stands on it. */
    const teleport = (simulation: Simulation, now: RiftRoom, at: Vec2) => {
        const { world, interventions } = simulation;
        // It is about the room as it is drawn now.
        if (settled?.world !== world || settled.room !== now) settle(simulation, now);
        const to = getCarvedPosition(now.dungeon.cell, at);
        const ground = groundFor(world);
        const free = ground.findSpot(to, 0);
        if (!ground.isOpen(to) || Math.hypot(free.x - to.x, free.y - to.y) > TOUCH) return;
        for (const player of listPlayers(world)) {
            interventions.send(player, to);
            // As when walking from the entrance.
            if (player.health <= 0) interventions.restore(player);
        }
    };

    const findCharacter = (world: World): ShownCharacter | null => {
        const [player] = listPlayers(world);
        if (!player || !world.rift || !isInRoom(player, world)) return null;
        const { x, y } = getDrawnPosition(world.rift.dungeon.cell, player.position);
        return { x: round(x), y: round(y), facing: round(player.facing) };
    };
    /** Says what has changed since the page last heard of it. */
    const tell = (areAwake: boolean) => {
        sinceTold++;
        if (areAwake === told.areAwake && sinceTold < TELL_TICKS) return;
        const now = { areAwake, character: findCharacter(game.world) };
        if (JSON.stringify(now) === JSON.stringify(told)) return;
        told = now;
        sinceTold = 0;
        onState(now);
    };

    /** Brings the world up to what the page asked for. Before every tick, as players come and go, and die. */
    const prepare = () => {
        const { world } = game;
        const players = listPlayers(world);
        if (settled?.world !== world) givenLevel = first.level;
        const isDead = players.some(({ health }) => health <= 0);
        const isBack = wasDead && !isDead;
        wasDead = isDead;
        const now = room;
        if (now && (settled?.world !== world || settled.room !== now || isBack))
            game.change((simulation) => settle(simulation, now));
        if (players.some((player) => !isInRoom(player, world))) game.change(goToEntrance);
        if (players.some(({ kind, health }) => kind !== shown.class && health > 0))
            game.change((simulation) => {
                for (const { id } of players)
                    simulation.changeKind(id, shown.class, { anywhere: true });
            });
        const { levels } = content;
        if (levels && givenLevel !== shown.level && players.length > 0) {
            givenLevel = shown.level;
            const wanted = getExperienceAt(levels, givenLevel);
            game.change(({ interventions }) => {
                for (const player of players)
                    interventions.giveExperience(player, wanted - (player.experience ?? 0));
            });
        }
        const isAnyoneAwake = listMonsters(world).some(({ asleep }) => !asleep);
        tell(isAnyoneAwake);
    };

    const clock = keepTicking({
        async tick(stillDue) {
            prepare();
            await game.tick(stillDue);
        },
        skip: (ticks) => game.skip(ticks),
        get speed() {
            return game.speed;
        },
    });
    const connections = new Set<Connection>();

    return {
        get world() {
            return game.world;
        },
        /** Lets someone play in it, see `Game.join`. */
        join(connection: Connection, params: URLSearchParams): void {
            connections.add(connection);
            connection.onClose(() => connections.delete(connection));
            game.join(connection, ...readIdentity(params));
        },
        control(asked: RoomControl): void {
            if (asked.type === 'show') {
                const isSame = (key: keyof ShownRoom) =>
                    JSON.stringify(shown[key]) === JSON.stringify(asked.shown[key]);
                const isSameRoom = (['place', 'plan', 'at', 'riftLevel'] as const).every(isSame);
                shown = asked.shown;
                // As long as nobody could stand there, the last one stays.
                if (!isSameRoom) room = furnish() ?? room;
            } else if (asked.type === 'walk') {
                seed = newSeed();
                room = furnish() ?? room;
                const now = room;
                if (!now) return;
                game.change((simulation) => {
                    settle(simulation, now);
                    goToEntrance(simulation);
                    for (const player of listPlayers(simulation.world))
                        if (player.health < getMaxHealth(content, player))
                            simulation.interventions.restore(player);
                });
            } else if (asked.type === 'teleport') {
                const now = room;
                if (now) game.change((simulation) => teleport(simulation, now, asked.position));
            } else if (asked.type === 'wake') {
                game.change(({ world }) => {
                    for (const monster of listMonsters(world)) monster.asleep = false;
                });
            } else {
                const now = room;
                if (now) game.change((simulation) => settle(simulation, now));
            }
        },
        /** Ends it, for everyone who plays in it. */
        stop(): void {
            clock.stop();
            for (const connection of connections) connection.close();
        },
    };
}

export type RoomGame = ReturnType<typeof createRoomGame>;
