import { getRadius } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { isInside } from '../sim/dungeon.ts';
import { getRiftMood } from '../sim/mood.ts';
import type { WornLook } from '../sim/vfx.ts';
import type { Actor } from '../sim/world.ts';
import { listWornAffixes } from '../sim/wornAffixes.ts';
import { getResourceMeter } from './buffMeters.ts';
import type { CameraFocus } from './cameraFocus.ts';
import type { createCollisionOverlay } from './debug/collisionOverlay.ts';
import type { createHitboxOverlay } from './debug/hitboxOverlay.ts';
import type { createDropLabels } from './dropLabels.ts';
import { findStares } from './eventNews.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { PointedNow, PointerTargets } from './pointerTargets.ts';
import { profiler } from './profiler/profiler.ts';
import type { createAimCursor } from './aimCursor.ts';
import type { ActorView, AuraView, DropView, Renderer } from './render/renderer.ts';
import type { Frame } from './session.ts';
import { shownPose } from './shownPose.ts';
import type { GameSound } from './sound/gameSound.ts';
import { describeDrops } from './view/dropViews.ts';
import { describeEntities } from './view/entityViews.ts';
import { getLightLeft } from './view/lightLeft.ts';
import { createToppling } from './view/toppling.ts';

/** Around an ally to ride on, as around people to talk to. */
const MOUNT_OUTLINE = 0xffe2a8;

/** The look that something our player wears brings, if anything does and they live. */
const getWornLook = (content: Content, player: Actor): WornLook | undefined =>
    player.health <= 0
        ? undefined
        : listWornAffixes(content, player).find(({ def }) => def.vfx?.look)?.def.vfx?.look;

/** Everyone around whom the picture takes on a colour, through something that they wear. */
const listAuras = (content: Content, actors: readonly Actor[]): AuraView[] =>
    actors.flatMap((actor) => {
        if (actor.health <= 0) return [];
        const { id, position } = actor;
        const aura = listWornAffixes(content, actor).find(({ def }) => def.vfx?.aura)?.def.vfx
            ?.aura;
        return aura ? [{ id, position, ...aura }] : [];
    });

/** What is in the picture, for what is shown over it. */
interface DrawnNow {
    dropViews: readonly DropView[];
    pointed: PointedNow;
}

/** Draws and sounds the world of a frame, with who and what the pointer is on in it. */
export function createWorldPicture({
    content,
    renderer,
    camera,
    sound,
    targets,
    dropLabels,
    hitboxes,
    collisionOverlay,
    aimCursor,
}: {
    content: Content;
    renderer: Renderer;
    camera: CameraFocus;
    sound: Pick<GameSound, 'hear'>;
    targets: Pick<PointerTargets, 'update' | 'listAreas' | 'worldPointer'>;
    dropLabels: Pick<ReturnType<typeof createDropLabels>, 'pointedAt'>;
    hitboxes: Pick<ReturnType<typeof createHitboxOverlay>, 'show'>;
    collisionOverlay: Pick<ReturnType<typeof createCollisionOverlay>, 'show'>;
    aimCursor: ReturnType<typeof createAimCursor>;
}) {
    // Not of a connection: what was knocked over stays so after losing one, as it compares rifts by what is in them.
    const toppling = createToppling(content);
    // As they were drawn last, a frame ago.
    const getFeetDown = (id: number) => renderer.getFeetDown?.(id);

    return (
        played: PlayedWorld,
        player: Actor,
        {
            shown,
            isFighting,
            time,
            seconds,
        }: {
            shown: Frame;
            isFighting: boolean;
            /** In milliseconds, as for the browser. */
            time: number;
            /** Since the last frame. */
            seconds: number;
        },
    ): DrawnNow => {
        const { session, viewBuilder, ownBars } = played;
        const { events, actors, plainEntities, drops, ties } = shown;
        const own = actors.find(({ id }) => id === player.id);
        if (own) camera.moveTo(own.position);
        const focus = camera.position;
        const stares = findStares(played, shown);
        const { rift, riftsClosed = 0, accounts } = session.world;
        const isInRift = rift !== null && isInside(rift.dungeon, focus);
        const { view, toppled, dropViews } = profiler.time('view', () => ({
            view: viewBuilder.view(actors, focus, shown.time, ties),
            toppled: toppling.update(rift, actors, events, shown.time),
            dropViews: describeDrops(content, drops, shown.time),
        }));
        const heard = {
            ...{ events, actors, rift, riftsClosed, toppled, time: shown.time },
            ...{ drops: dropViews.drops, items: drops },
        };
        profiler.time('sound', () => sound.hear({ ...heard, self: player.id, getFeetDown }, focus));

        // Before drawing, so that the mark is under whoever was just locked on to.
        profiler.begin('pointer');
        const pointed = targets.update(player, { time, viewTime: view.time });
        const { aimedAt, outline, isOnOpponent, mount, clickable, mark } = pointed;
        aimCursor.update({ isOnOpponent, events, self: player.id, time });
        hitboxes.show(() => targets.listAreas(player, plainEntities, clickable));
        collisionOverlay.show(
            { ground: session.ground, radius: getRadius(content, player), from: focus },
            played.walkToGoal.destination,
            renderer.screenToGround(targets.worldPointer),
            (ground, height) => renderer.toScreen(ground, height),
        );
        profiler.end();

        // Only our own, as that of others is for them to look after.
        const resource = getResourceMeter(content, player);
        const showOwn = (actor: ActorView): ActorView => ({
            ...shownPose.apply(actor, view.time),
            ...(resource && { resource }),
            barsShown: ownBars.update(actor, isInRift || isFighting, seconds),
        });
        const outlineActor = (actor: ActorView): ActorView => {
            if (actor.id === mount?.id) return { ...actor, outline: MOUNT_OUTLINE };
            return actor.id === aimedAt?.id ? { ...actor, outline } : actor;
        };
        const { pointedAt } = dropLabels;
        renderer.render({
            ...view,
            actors: view.actors
                .map(outlineActor)
                .map((actor) => (actor.id === player.id ? showOwn(actor) : actor)),
            entities: describeEntities(content, plainEntities, {
                pointedAt: clickable?.id,
                account: accounts?.[player.account ?? -1],
                stares,
            }),
            drops: dropViews.drops.map((drop) =>
                drop.id === pointedAt ? { ...drop, isPointedAt: true } : drop,
            ),
            effects: [...view.effects, ...dropViews.effects],
            rift,
            isInRift,
            mood: isInRift && rift ? getRiftMood(content, rift) : content.room.mood,
            dimmed: isInRift ? getLightLeft(content, actors) : 1,
            wornLook: getWornLook(content, player),
            auras: listAuras(content, actors),
            toppled,
            ...(mark && { lockOn: mark }),
        });
        return { dropViews: dropViews.drops, pointed };
    };
}
