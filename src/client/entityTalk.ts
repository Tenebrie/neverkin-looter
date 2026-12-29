import { EMPTY_COLLECTION, getTierProgress } from '../sim/collection.ts';
import type { LevelRange } from '../sim/collection.ts';
import type { Content } from '../sim/content.ts';
import {
    findMinded,
    findMinder,
    findUsable,
    getEntityDef,
    getTalk,
    WEEKDAYS,
} from '../sim/entities.ts';
import { getOpenRift, getRiftChoice } from '../sim/rift.ts';
import type { Actor } from '../sim/world.ts';
import type { createChoiceBox } from './choiceBox.ts';
import type { EntityMenu } from './entityMenu.ts';
import { getEntityMenu } from './entityMenu.ts';
import type { InventoryPanel } from './inventoryPanel.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { Renderer } from './render/renderer.ts';
import type { Session } from './session.ts';
import { findStoppingPlace } from './stoppingPlace.ts';
import { getClothesSold } from './view/clothesSold.ts';

/** How far to the side someone still counts as straight ahead, in pixels. */
const AHEAD = 70;

/** What an entity asks now, for as long as the player can reach it. Undefined if it asks nothing. */
function getMenu(
    content: Content,
    { world }: Session,
    player: Actor,
    id: number,
): EntityMenu | undefined {
    const entity = world.plainEntities.find((other) => other.id === id);
    if (!entity || player.health <= 0) return undefined;
    const def = getEntityDef(content, entity.kind);
    const { x, y } = entity.position;
    const isInReach = getTalk(def)
        ? Math.hypot(x - player.position.x, y - player.position.y) <= (def.reach ?? 0)
        : // What is chosen goes to the thing that the key would use, so nothing else may ask.
          findUsable(content, world, player)?.entity.id === id;
    if (!isInReach) return undefined;
    const choice = getRiftChoice(content, world, player);
    const minding = findMinder(content, world, entity);
    const minder = minding && getEntityDef(content, minding.kind);
    const account = world.accounts?.[player.account ?? -1];
    const isDressedUp = getClothesSold(content, minder ?? def, account).length > 0;
    const collection = account?.collection ?? EMPTY_COLLECTION;
    const getProgress = (rifts: LevelRange) => getTierProgress(content, collection, rifts);
    const rift = getOpenRift(world);
    const today = WEEKDAYS[new Date().getDay()]!;
    return getEntityMenu(def, { rift, choice, minder, isDressedUp, today, getProgress });
}

export interface EntityTalk {
    /** Whether something is being asked, which then hears of keys first. */
    readonly isOpen: boolean;
    /** For a press of the interaction key that came before the question was there. */
    pressAgain(): void;
    /**
     * Opens what an entity asks, or what they mind if that is someone. Whoever would slide out of reach before they stand walks
     * back first, and is asked on arrival. Returns whether it asks anything.
     */
    open(id: number): boolean;
    /** Ends it, if there is any. */
    leave(): void;
    /** Shows what it asks by now, and closes it once it can't be asked. Call once per frame. */
    update(canAsk: boolean): void;
}

/** Talking to people, and what things ask of whoever uses them. */
export function createEntityTalk({
    content,
    renderer,
    choiceBox,
    inventory,
    getPlayed,
}: {
    content: Content;
    renderer: Pick<Renderer, 'toScreen'>;
    choiceBox: ReturnType<typeof createChoiceBox>;
    inventory: Pick<InventoryPanel, 'isOpen' | 'toggle' | 'closeBeside'>;
    getPlayed: () => PlayedWorld;
}): EntityTalk {
    return {
        get isOpen() {
            return choiceBox.isOpen;
        },
        pressAgain: () => choiceBox.pressAgain(),
        leave: () => choiceBox.close(),
        open(id) {
            const played = getPlayed();
            const { session } = played;
            const { player, world } = session;
            const clicked = world.plainEntities.find((other) => other.id === id);
            const entity = clicked && findMinded(content, world, clicked);
            const now = player && entity && getMenu(content, session, player, entity.id);
            const position = now && findStoppingPlace(content, player, session.ground);
            const isStaying =
                position && getMenu(content, session, { ...player, position }, entity.id);
            const asks = isStaying && now;
            played.asking = asks && entity?.id;
            const isRight =
                entity && renderer.toScreen(entity.position, 0).x > window.innerWidth / 2 + AHEAD;
            // Controls take both sides.
            if (asks?.type === 'controls' && inventory.isOpen) inventory.toggle();
            // Across from whoever asks, so that both can be seen. The bag is on the right.
            choiceBox.open(asks, isRight || inventory.isOpen ? 'left' : 'right');
            if (!asks) {
                if (now) played.walkToGoal.start({ type: 'entity', id: entity.id });
                return now !== undefined;
            }
            inventory.closeBeside();
            // One stays to talk, wherever one was going.
            played.walkToGoal.cancel();
            return true;
        },
        // Also without a player, as a lost connection ends every talk.
        update(canAsk) {
            if (!choiceBox.isOpen) return;
            const { session, asking } = getPlayed();
            const { player } = session;
            const asks =
                canAsk && player && asking !== undefined
                    ? getMenu(content, session, player, asking)
                    : undefined;
            choiceBox.update(asks, performance.now());
        },
    };
}
