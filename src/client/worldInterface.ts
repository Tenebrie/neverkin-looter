import { getAccountInReach } from '../sim/accounts.ts';
import { EMPTY_COLLECTION } from '../sim/collection.ts';
import type { Content } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import type { VesselBar } from './bar/vesselBar.ts';
import { PEEK_ITEM_NAMES } from './bindings.ts';
import type { CameraFocus } from './cameraFocus.ts';
import type { createCharacterSheet } from './characterSheet.ts';
import type { createChoiceBox } from './choiceBox.ts';
import type { createCollectionPanel } from './collectionPanel.ts';
import type { createConfirmBox } from './confirmBox.ts';
import type { createDamageNumbers } from './damageNumbers.ts';
import type { createDropNames } from './dropNames.ts';
import type { createFriendBars } from './friendBars.ts';
import { describeFriends } from './friendBars.ts';
import type { createHud } from './hud.ts';
import { findBoss } from './hud.ts';
import type { Input } from './input.ts';
import type { InventoryPanel } from './inventoryPanel.ts';
import type { createLabels } from './labels.ts';
import type { OpenPanels } from './openPanels.ts';
import { listOverheadTexts } from './overheadTexts.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { PointedNow } from './pointerTargets.ts';
import { profiler } from './profiler/profiler.ts';
import type { DropView, Renderer } from './render/renderer.ts';
import type { Frame } from './session.ts';
import type { createSkillMenu } from './skillMenu.ts';
import type { createTargetFrame } from './targetFrame.ts';

/** What is shown over a frame of the world. */
interface ShownNow {
    shown: Frame;
    dropViews: readonly DropView[];
    pointed: PointedNow;
    isFighting: boolean;
    /** In milliseconds, as for the browser. */
    time: number;
    /** How many seconds the skill bar goes on by. */
    skillBarSeconds: number;
}

/**
 * Shows all of the interface that is about the world of a frame, over its picture: names, numbers, panels and bars.
 * Call what it returns after drawing the picture, as it asks where things are in it.
 */
export function createWorldInterface({
    content,
    renderer,
    camera,
    input,
    panels,
    ...parts
}: {
    content: Content;
    renderer: Pick<Renderer, 'toScreen' | 'getScreenBounds'>;
    camera: Pick<CameraFocus, 'isInSight'>;
    input: Pick<Input, 'isHeld' | 'presses'>;
    panels: Pick<OpenPanels, 'blocks' | 'keeps'>;
    dropNames: Pick<ReturnType<typeof createDropNames>, 'show'>;
    damageNumbers: ReturnType<typeof createDamageNumbers>;
    labels: ReturnType<typeof createLabels>;
    choiceBox: Pick<ReturnType<typeof createChoiceBox>, 'says'>;
    inventory: Pick<InventoryPanel, 'show' | 'isOpen' | 'isBesideOpen' | 'besideOpens'>;
    collectionPanel: Pick<ReturnType<typeof createCollectionPanel>, 'show'>;
    confirmBox: Pick<ReturnType<typeof createConfirmBox>, 'paint'>;
    characterSheet: Pick<ReturnType<typeof createCharacterSheet>, 'show'>;
    skillMenu: Pick<ReturnType<typeof createSkillMenu>, 'show'>;
    vesselBar: Pick<VesselBar, 'press' | 'show'>;
    targetFrame: ReturnType<typeof createTargetFrame>;
    friendBars: ReturnType<typeof createFriendBars>;
    hud: Pick<ReturnType<typeof createHud>, 'show'>;
}): (played: PlayedWorld, player: Actor, now: ShownNow) => void {
    const showLabels = (played: PlayedWorld, player: Actor, now: ShownNow) => {
        const { shown, dropViews, pointed, isFighting } = now;
        const { clickable, mount, isHeld } = pointed;
        const { drops } = shown;
        const { collection = EMPTY_COLLECTION } = getOwnAccount(played, player) ?? {};
        parts.dropNames.show(played, player, {
            ...{ drops, views: dropViews, collection, isFighting },
            isPeeking: input.isHeld(PEEK_ITEM_NAMES.codes),
            isBusy: isHeld || played.lockedOn !== undefined,
        });
        parts.damageNumbers.show(played.viewBuilder.damageNumbers(shown.time));
        const { says } = parts.choiceBox;
        const above = { player, shown, clickable, mount, says };
        parts.labels.show(listOverheadTexts(content, renderer, played, above));
    };

    const showPanels = (played: PlayedWorld, player: Actor, { time }: ShownNow) => {
        const { inventory } = parts;
        const { world } = played.session;
        const account = getOwnAccount(played, player);
        inventory.show(player, account, (screen) =>
            getAccountInReach(content, world, player, screen),
        );
        const isAtTailor = inventory.besideOpens === 'collection';
        const collection = account?.collection ?? EMPTY_COLLECTION;
        parts.collectionPanel.show(isAtTailor ? collection : undefined, time);
        parts.confirmBox.paint(time);
        parts.characterSheet.show(player, inventory.isOpen && !panels.blocks('characterSheet'));
        parts.skillMenu.show(player);
    };

    const showHud = (played: PlayedWorld, player: Actor, { shown }: ShownNow) => {
        const { session, viewBuilder, pointedAt, pointedAlly, lockedOn } = played;
        const { actors, plainEntities, drops } = shown;
        const { world } = session;
        const boss = findBoss(content, player, actors);
        // What a boss goes through matters all the time, not only to whoever points at it.
        const target = pointedAlly ?? lockedOn ?? pointedAt ?? boss;
        parts.targetFrame.show(
            target,
            (lockedOn !== undefined && !pointedAlly) || panels.keeps('target'),
            boss !== undefined && target?.id === boss.id,
        );
        parts.friendBars.show(
            describeFriends(content, player, actors, world.rift, (at) => camera.isInSight(at)),
        );
        parts.hud.show({
            player,
            boss,
            world: { ...world, plainEntities, drops },
            healthGhostOf: (id) => viewBuilder.healthGhostOf(id),
            isBesideOpen: parts.inventory.isBesideOpen,
        });
    };

    return (played, player, now) => {
        profiler.time('labels', () => showLabels(played, player, now));
        profiler.time('panels', () => showPanels(played, player, now));
        profiler.time('skillBar', () => {
            for (const slot of input.presses())
                if (!panels.blocks('keys')) parts.vesselBar.press(slot);
            parts.vesselBar.show(player, now.skillBarSeconds);
        });
        profiler.time('hud', () => showHud(played, player, now));
    };
}

const getOwnAccount = ({ session }: PlayedWorld, player: Actor) =>
    session.world.accounts?.[player.account ?? -1];
