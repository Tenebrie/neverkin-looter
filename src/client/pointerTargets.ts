import { getMaxHealth } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import type { Entity } from '../sim/entities.ts';
import { canRide, isInRideReach } from '../sim/riding.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { findClickableUnder, listClickAreas } from './clickableUnder.ts';
import type { EditMode } from './editMode/editMode.ts';
import { isPanelLike } from './elements.ts';
import type { EntityTalk } from './entityTalk.ts';
import type { Input } from './input.ts';
import { isSteering, LOCK_ON_CODES, OPPONENT_COLOR } from './lockOn.ts';
import type { OpenPanels } from './openPanels.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { LockOnView, Renderer } from './render/renderer.ts';
import type { PickArea } from './targetFrame.ts';
import { findPointedAt, getHealingColor, isHealable, listPickAreas } from './targetFrame.ts';

/** What the pointer is on in one frame. Who it is on for skills is in the `PlayedWorld`. */
export interface PointedNow {
    /** Who or what a click would use. */
    clickable: Entity | undefined;
    /** Who a click would hop on or off. */
    mount: Actor | undefined;
    /** Whoever skills go for, and the colour around them. */
    aimedAt: Actor | undefined;
    outline: number;
    /** Whether that is an opponent. */
    isOnOpponent: boolean;
    /** Whether a skill is held, which keeps the aim on them. */
    isHeld: boolean;
    /** The mark under them. */
    mark: LockOnView | undefined;
}

export interface PointerTargets {
    /** Uses who or what was clicked, if anything was. Returns whether it takes the click. */
    takeClick(): boolean;
    /** Looks again at what the pointer is on. `time` is in milliseconds, and `viewTime` in seconds, as for the view. */
    update(player: Actor, now: { time: number; viewTime: number }): PointedNow;
    /** Where the pointer is on everything that it can be on, for the debug view. */
    listAreas(
        player: Actor,
        entities: readonly Entity[],
        clickable: Entity | undefined,
    ): { area: PickArea; isPicked: boolean }[];
    /** Where the pointer is for the world, which it leaves as it is while the terminal dims it. */
    readonly worldPointer: Vec2;
}

const isOnPanel = ({ x, y }: Vec2) => isPanelLike(document.elementFromPoint(x, y));

/** Finds who and what the pointer is on, and does what a click on them means. */
export function createPointerTargets({
    content,
    renderer,
    input,
    panels,
    talk,
    isWorldDimmed,
    keepPointedAt,
    getPlayed,
}: {
    content: Content;
    renderer: Pick<Renderer, 'toScreen' | 'getScreenBounds'>;
    input: Pick<Input, 'pointer' | 'isHeld'>;
    panels: Pick<OpenPanels, 'blocks' | 'keeps'>;
    talk: Pick<EntityTalk, 'open'>;
    isWorldDimmed: () => boolean;
    keepPointedAt: EditMode['keepPointedAt'];
    getPlayed: () => PlayedWorld;
}): PointerTargets {
    let worldPointer = input.pointer();
    const toScreen = (ground: Vec2, height: number) => renderer.toScreen(ground, height);
    const getBounds = (id: number) => renderer.getScreenBounds(id);

    /** Who or what under the pointer can be used with a click, if clicks are for the world. An opponent there goes first. */
    const findClickable = (): Entity | undefined => {
        const { session, pointedAt, isInFight } = getPlayed();
        const { player, world } = session;
        if (!player || player.health <= 0 || pointedAt || panels.blocks('people')) return undefined;
        const found = findClickableUnder(
            ...([content, world.plainEntities, input.pointer(), getBounds, isInFight] as const),
        );
        return found && !isOnPanel(input.pointer()) ? found : undefined;
    };
    /** Uses who or what was clicked, and walks there first if needed. Returns whether there is any. */
    const approachClicked = (): boolean => {
        const clicked = findClickable();
        if (!clicked) return false;
        if (!talk.open(clicked.id))
            getPlayed().walkToGoal.start({ type: 'entity', id: clicked.id });
        return true;
    };

    /** Whether a click on them has us hop on or off. One who heals them does that first. */
    const isMeantToRide = (_content: Content, player: Actor, actor: Actor): boolean =>
        player.ridesOn === actor.id ||
        (canRide(content, getPlayed().session.world.actors, player, actor) &&
            !(isHealable(content, player, actor) && actor.health < getMaxHealth(content, actor)));
    /** The ally under the pointer to ride on, or who we ride on already. Never in a fight, where clicks are for skills. */
    const findMountUnder = (): Actor | undefined => {
        const { session, pointedAt, isInFight, shownActors } = getPlayed();
        const { player } = session;
        if (!player || player.health <= 0 || pointedAt || isInFight) return undefined;
        const at = input.pointer();
        if (panels.blocks('mounts') || isOnPanel(at)) return undefined;
        return findPointedAt(
            ...([content, player, shownActors, at, toScreen, getBounds, isMeantToRide] as const),
        );
    };
    /** Hops on the ally who was clicked, after walking there if needed, or off. Returns whether there is one. */
    const rideOnClick = (): boolean => {
        const played = getPlayed();
        const { player } = played.session;
        const mount = findMountUnder();
        if (!player || !mount) return false;
        if (player.ridesOn === mount.id) played.rideWish = 'off';
        else if (isInRideReach(player, mount)) played.rideWish = mount.id;
        else played.walkToGoal.start({ type: 'mount', id: mount.id });
        return true;
    };

    /** Not once we are elsewhere, such as back in town after dying. */
    const isInWindow = (actor: Actor | undefined) => {
        if (!actor) return false;
        const { x, y } = toScreen(actor.position, 0);
        return x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight;
    };
    const findPointed = (player: Actor, isMeant?: typeof isHealable) =>
        findPointedAt(
            ...([content, player, getPlayed().shownActors, worldPointer] as const),
            ...([toScreen, getBounds, isMeant] as const),
        );

    return {
        takeClick: () => !panels.blocks('clicks') && (approachClicked() || rideOnClick()),
        update(player, { time, viewTime }) {
            const played = getPlayed();
            const { shownActors } = played;
            const pointer = input.pointer();
            if (!isWorldDimmed()) worldPointer = pointer;
            const isUnder = panels.blocks('opponents') ? undefined : findPointed(player);
            // In the menu, the last one stays, so that the pointer can go to what it says about them.
            const isKept =
                panels.keeps('target') &&
                (!isUnder || isOnPanel(pointer)) &&
                isInWindow(played.pointedAt);
            const kept = isKept ? played.pointedAt : isUnder;
            const pointedAtId = keepPointedAt(kept?.id, time);
            const pointedAt = shownActors.find(({ id }) => id === pointedAtId);
            played.pointedAt = pointedAt;
            const isTargeting = !panels.blocks('targeting');
            const pointedAlly = isTargeting ? findPointed(player, isHealable) : undefined;
            played.pointedAlly = pointedAlly;
            const clickable = findClickable();
            const mount = clickable ? undefined : findMountUnder();
            const isHeld = isTargeting && input.isHeld(LOCK_ON_CODES);
            const isLocking = isHeld && !isSteering(content, player);
            const lockedOn = played.lockOn.update(isLocking, pointedAt, shownActors);
            played.lockedOn = lockedOn;
            const outline = pointedAlly ? getHealingColor(content, player) : OPPONENT_COLOR;
            // An ally to heal goes first here too, and has a mark while a skill is held, as opponents have.
            const marked = pointedAlly ? (isHeld ? pointedAlly : undefined) : lockedOn;
            const mark = played.lockOnMark.update(marked, outline, viewTime);
            const aimedAt = pointedAlly ?? lockedOn ?? pointedAt;
            const isOnOpponent = !pointedAlly && aimedAt !== undefined;
            return { clickable, mount, aimedAt, outline, isOnOpponent, isHeld, mark };
        },
        listAreas(player, entities, clickable) {
            const { shownActors, pointedAt, isInFight } = getPlayed();
            return [
                ...listPickAreas(content, player, shownActors, toScreen, getBounds).map(
                    ({ actor, area }) => ({ area, isPicked: actor === pointedAt }),
                ),
                ...listClickAreas(content, entities, getBounds, isInFight).map(
                    ({ entity, area }) => ({ area, isPicked: entity.id === clickable?.id }),
                ),
            ];
        },
        get worldPointer() {
            return worldPointer;
        },
    };
}
