import { getName } from '../sim/actorStats.ts';
import type { Collection } from '../sim/collection.ts';
import { isMissing } from '../sim/collection.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import type { ItemDrop } from '../sim/loot.ts';
import { canPickUp } from '../sim/loot.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { PEEK_ITEM_NAMES } from './bindings.ts';
import type { CameraFocus } from './cameraFocus.ts';
import type { createDropLabels, DropLabel } from './dropLabels.ts';
import { getDropName } from './dropLabels.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { DropView, Renderer } from './render/renderer.ts';
import { DROP_SECONDS } from './render/renderer.ts';
import { getShownRarity } from './shownRarity.ts';
import { isUniqueDrop } from './view/dropViews.ts';

/** How high above the ground the names of items are. */
const LABEL_HEIGHT = 0.5;
/** How tall the bag of an item on the ground is, in world units. */
const BAG_HEIGHT = 0.4;
/** Names of items are wider than what they belong to. */
const LABEL_MARGIN = 300;
const NAMELESS_STORED_AS = 'entailorment-nameless-items';

/** What is on the ground in this frame, and what the player is busy with. */
interface OnGround {
    drops: readonly ItemDrop[];
    views: readonly DropView[];
    collection: Collection;
    /** Whether they hold the key that shows names. */
    isPeeking: boolean;
    isFighting: boolean;
    /** Whether they hold a skill, or are locked on to someone. */
    isBusy: boolean;
}

/** The names of what lies on the ground, which the player can hide, for as long as the browser remembers it. */
export function createDropNames({
    content,
    renderer,
    camera,
    dropLabels,
    say,
}: {
    content: Content;
    renderer: Pick<Renderer, 'toScreen'>;
    camera: Pick<CameraFocus, 'isInSight'>;
    dropLabels: ReturnType<typeof createDropLabels>;
    say: (text: string) => void;
}) {
    let areItemsNamed = localStorage.getItem(NAMELESS_STORED_AS) !== 'true';

    /** Where its bag is in the window. A little wider than it looks, as it is small. */
    const getBagSpot = (position: Vec2) => {
        const middle = renderer.toScreen(position, BAG_HEIGHT / 2);
        const top = renderer.toScreen(position, BAG_HEIGHT);
        return { ...middle, radius: Math.max(28, (middle.y - top.y) * 4.5) };
    };
    /** Whose a drop is, as the friends' bars call them. */
    const getOwnerName = (actors: readonly Actor[], id: number | undefined) => {
        const owner = actors.find((actor) => actor.id === id);
        return owner ? getName(content, owner) : 'Another player';
    };

    return {
        /** Shows or hides them. */
        toggle(): void {
            areItemsNamed = !areItemsNamed;
            localStorage.setItem(NAMELESS_STORED_AS, `${!areItemsNamed}`);
            say(
                areItemsNamed
                    ? 'Item names shown'
                    : `Item names hidden. Hold ${PEEK_ITEM_NAMES.label} to see them`,
            );
        },
        /** Call once per frame. */
        show(played: PlayedWorld, player: Actor, ground: OnGround): void {
            const { drops, views, collection, isPeeking, isFighting, isBusy } = ground;
            const { tick } = played.session.world;
            // In the air, a name would only be in the way of seeing it fly. What hops on the spot keeps it, so that
            // one can go on trying to pick it up.
            const { landed: before } = played;
            const landed = new Set(
                views.flatMap(({ id, age, position, from }) => {
                    const isInPlace = position.x === from.x && position.y === from.y;
                    return age >= DROP_SECONDS || (isInPlace && before.has(id)) ? [id] : [];
                }),
            );
            played.landed = landed;
            const areNamed = areItemsNamed || isPeeking;
            const named = drops.filter(
                (drop) => landed.has(drop.id) && camera.isInSight(drop.position),
            );
            played.seenItems = areNamed ? named.map(({ item }) => item.id) : [];
            const describe = (drop: ItemDrop): DropLabel => {
                const { id, item, position, unidentified, owner } = drop;
                const isReserved = !canPickUp(drop, player, tick);
                return {
                    id,
                    item,
                    text: getDropName(content, drop),
                    rarity: getShownRarity(content, item),
                    isUnique: isUniqueDrop(content, drop),
                    // One that nobody has found, they have never handed in.
                    isMissing:
                        unidentified !== undefined || isMissing(content, collection, item.kind),
                    ...(unidentified && { unidentified }),
                    at: renderer.toScreen(position, LABEL_HEIGHT),
                    bag: getBagSpot(position),
                    isReserved,
                    ...(isReserved && { owner: getOwnerName(played.shownActors, owner) }),
                };
            };
            dropLabels.show(
                drops
                    .filter(
                        ({ id, position }) =>
                            landed.has(id) && camera.isInSight(position, LABEL_MARGIN),
                    )
                    .map(describe),
                getActorDef(content, player).body,
                player,
                {
                    isAiming: played.pointedAt !== undefined,
                    isBusy,
                    isFighting: isFighting && !isPeeking,
                    isNameless: !areNamed,
                },
            );
        },
    };
}
