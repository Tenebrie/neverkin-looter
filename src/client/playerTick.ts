import { getRadius } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { findUsable } from '../sim/entities.ts';
import { findDropInReach } from '../sim/loot.ts';
import { canRide, isInRideReach } from '../sim/riding.ts';
import { isInUse } from '../sim/skills.ts';
import type { Actor, SkillSlot, Vec2 } from '../sim/world.ts';
import type { VesselBar } from './bar/vesselBar.ts';
import { SLOTS } from './bindings.ts';
import type { CameraFocus } from './cameraFocus.ts';
import type { EntityTalk } from './entityTalk.ts';
import type { Input } from './input.ts';
import type { InventoryPanel } from './inventoryPanel.ts';
import type { ItemHandling } from './itemHandling.ts';
import { isSteering } from './lockOn.ts';
import type { OpenPanels } from './openPanels.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { Renderer } from './render/renderer.ts';
import type { createSkillMenu } from './skillMenu.ts';
import { isSkillReady, mustWait, repeatsWhileHeld } from './skillReadiness.ts';

export interface PlayerTick {
    /** Acts for one tick. Call at the simulation rate. */
    act(): void;
    /** Remembers what the pointer is on, as the key of a skill goes down or for as long as it is. */
    rememberAim(slot: SkillSlot, how: 'press' | 'point'): void;
}

/** Turns keys, clicks and what is under way into what our player does in each tick. */
export function createPlayerTick({
    content,
    renderer,
    input,
    camera,
    panels,
    talk,
    items,
    inventory,
    skillMenu,
    vesselBar,
    say,
    getPlayed,
}: {
    content: Content;
    renderer: Pick<Renderer, 'screenToGround'>;
    input: Input;
    camera: CameraFocus;
    panels: Pick<OpenPanels, 'blocks'>;
    talk: Pick<EntityTalk, 'isOpen' | 'open' | 'pressAgain' | 'leave'>;
    items: Pick<ItemHandling, 'pickUp' | 'sayIfNoRoom'>;
    inventory: Pick<InventoryPanel, 'isBesideOpen' | 'leaveBeside'>;
    skillMenu: Pick<ReturnType<typeof createSkillMenu>, 'takeChoice'>;
    vesselBar: Pick<VesselBar, 'use'>;
    say: (text: string) => void;
    getPlayed: () => PlayedWorld;
}): PlayerTick {
    const getSeen = () => renderer.screenToGround(input.pointer());
    /** Where on the ground the pointer is, for our player, who may be drawn a little behind. */
    const getAimOf = ({ position: { x, y } }: Actor, seen = getSeen()): Vec2 => {
        const offset = camera.getOffset(seen);
        return { x: x + offset.x, y: y + offset.y };
    };
    const rememberAim: PlayerTick['rememberAim'] = (slot, how) => {
        const { session, pointedAlly, lockedOn, pointedAt, pressAim } = getPlayed();
        const { player } = session;
        if (!player) return;
        const who = pointedAlly ?? lockedOn ?? pointedAt;
        pressAim[how](slot, {
            at: getAimOf(player, who?.position),
            ...(who && { who: { id: who.id, isAlly: who === pointedAlly } }),
        });
    };

    /** Stands still, and keeps facing the same way by aiming at our own feet. */
    const standStill = ({ session, walkToGoal, itemActions }: PlayedWorld, player: Actor) => {
        walkToGoal.cancel();
        if (panels.blocks('itemActions')) itemActions.length = 0;
        const item = itemActions.shift();
        const aim = { ...player.position };
        session.tick({ move: { x: 0, y: 0 }, aim, ...(item && { item }) });
    };

    /** Goes on to what was clicked, and does what it was for on arrival. */
    const walk = (played: PlayedWorld, player: Actor) => {
        const { session, walkToGoal } = played;
        const step = walkToGoal.step(player, session.ground, getRadius(content, player));
        if (step?.type === 'giveUp') say("Can't get there");
        if (step?.type === 'walk') return { move: step.move };
        if (step?.type !== 'arrive') return {};
        const { goal } = step;
        if (goal.type === 'drop') items.pickUp(goal.id, goal.toHand);
        else if (goal.type === 'mount') played.rideWish = goal.id;
        else if (!talk.open(goal.id)) return { clicked: goal.id };
        return {};
    };

    /** What the key to interact does about riding, once nothing else is in reach. It also works in a fight. */
    const findRideWish = ({ session }: PlayedWorld, player: Actor): number | 'off' | undefined => {
        if (player.ridesOn !== undefined) return 'off';
        const { actors } = session.world;
        return actors.find(
            (actor) => isInRideReach(player, actor) && canRide(content, actors, player, actor),
        )?.id;
    };
    /** Does what the key to interact is for, if it was pressed. Returns whether the world has to hear of it. */
    const interact = (played: PlayedWorld, player: Actor): boolean => {
        if (!input.interact()) return false;
        // Pressed twice before we heard of the first. The second one is the answer.
        if (talk.isOpen) {
            talk.pressAgain();
            return false;
        }
        // Whoever is at a shop or the locker is done there, before anything else.
        if (inventory.isBesideOpen) {
            inventory.leaveBeside();
            return false;
        }
        const { world } = played.session;
        // Picking up is up to the client, so it can be seen at once.
        const drop = findDropInReach(world.drops, player, world.tick);
        if (drop) {
            items.pickUp(drop.id);
            return false;
        }
        const isAble = player.health > 0;
        const used = isAble && findUsable(content, world, player);
        if (used && talk.open(used.entity.id)) return false;
        if (isAble && !used) played.rideWish ??= findRideWish(played, player);
        return true;
    };

    const act = () => {
        const played = getPlayed();
        const { session, pressAim } = played;
        const { player } = session;
        if (!player) return;
        if (panels.blocks('moves')) {
            standStill(played, player);
            return;
        }
        // The server can start it before we would, such as when it knows that the last one was interrupted.
        const { asked } = played;
        if (
            asked &&
            player.action?.skill !== asked.during &&
            isInUse(content, player, asked.slot)
        ) {
            input.used(asked.slot);
            pressAim.start(asked.slot);
        }
        const skill = input.skill({
            isReady: (slot) => isSkillReady(content, player, slot),
            mustWait: (slot) => mustWait(content, player, slot),
            repeats: (slot) => repeatsWhileHeld(content, player, slot),
        });
        for (const { slot } of SLOTS) if (input.isSlotHeld(slot)) rememberAim(slot, 'point');
        // Moving or attacking stops walking to what was clicked.
        const wanted = input.move();
        if (wanted.x !== 0 || wanted.y !== 0 || skill !== undefined) played.walkToGoal.cancel();
        items.sayIfNoRoom();
        const walked = walk(played, player);
        const { clicked } = walked;
        const move = walked.move ?? wanted;
        // Whoever sets off is done talking, and at the shop or the locker. One who still walked as it opened isn't.
        const isWalking = move.x !== 0 || move.y !== 0;
        if (isWalking && !played.wasWalking) {
            talk.leave();
            if (inventory.isBesideOpen) inventory.leaveBeside();
        }
        played.wasWalking = isWalking;

        // The camera trails the simulation by a fraction of a tick. Aiming relative to the camera's
        // focus keeps that from making the player's facing jitter. Walking to an item, we look ahead.
        const { pointedAlly, lockedOn } = played;
        const [ally, locked] = isSteering(content, player) ? [] : [pointedAlly, lockedOn];
        const seen = played.aimEase.update(camera.position, locked?.position, getSeen());
        const { x, y } = player.position;
        // Whoever stands and reads a menu keeps facing the same way, by aiming at their own feet.
        const isBrowsing =
            panels.blocks('facing') &&
            !(isWalking || skill !== undefined || player.action || locked || ally);
        // An ally to heal goes before whoever we are locked on to, and walking.
        const live =
            walked.move && !locked && !ally
                ? { x: x + move.x * 5, y: y + move.y * 5 }
                : isBrowsing
                  ? { x, y }
                  : getAimOf(player, ally?.position ?? seen);
        // Once its key is up, a skill still goes where the pointer was, and only then follows it again.
        const kept = pressAim.find(
            content,
            player,
            skill,
            (slot) => input.isSlotHeld(slot),
            (id) => {
                const actor = played.shownActors.find((one) => one.id === id && one.health > 0);
                return actor && getAimOf(player, actor.position);
            },
        );
        const allyId = kept ? kept.who?.isAlly && kept.who.id : ally?.id;
        const before = player.action;
        const isUsing = interact(played, player);
        const { rideWish: wish, chosen: picked } = played;
        played.rideWish = undefined;
        played.chosen = undefined;
        const item = played.itemActions.shift();
        const skillChoice = skillMenu.takeChoice();
        session.tick({
            move,
            aim: kept?.at ?? live,
            ...(typeof allyId === 'number' && { ally: allyId }),
            ...(skill !== undefined && { skill }),
            ...((isUsing || picked) && { interact: true }),
            ...(clicked !== undefined && { interact: clicked }),
            ...picked,
            ...(wish !== undefined && { ride: wish }),
            ...(item && { item }),
            ...(skillChoice && { skillChoice }),
        });
        const { action } = player;
        played.asked = skill === undefined ? undefined : { slot: skill, during: action?.skill };
        if (skill === undefined || action === before) return;
        if (isInUse(content, player, skill)) {
            input.used(skill);
            pressAim.start(skill);
            vesselBar.use(skill);
        }
    };
    return { act, rememberAim };
}
