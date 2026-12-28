import { getItemName, isUnique } from '../sim/affixes.ts';
import { isPrecious, planHandIn } from '../sim/collection.ts';
import type { Content } from '../sim/content.ts';
import type { ItemAction } from '../sim/inventory.ts';
import { getWornItems, isHighEnough } from '../sim/inventory.ts';
import type { Item } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { getLevel } from '../sim/levels.ts';
import { canPickUp, PICK_UP_REACH, planItemAction } from '../sim/loot.ts';
import { planItemSale, planTrade } from '../sim/trading.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import type { createConfirmBox, Question } from './confirmBox.ts';
import { getDropName } from './dropLabels.ts';
import type { InventoryPanel, PanelAction } from './inventoryPanel.ts';
import type { PlayedWorld } from './playedWorld.ts';
import { getShownRarity } from './shownRarity.ts';
import type { GameSound } from './sound/gameSound.ts';
import { describeHandInProblem, describeProblem } from './tradeText.ts';

/** What takes an item from where it is. */
const LIFTS: ReadonlySet<ItemAction['type']> = new Set(['take', 'move', 'equip', 'unequip']);

export interface ItemHandling {
    /** Does what the player asked for in the bag, on the next tick, or says why not. */
    act(wanted: PanelAction): void;
    /** Picks something up if it can, walking there first if needed, or says why not. */
    pickUp(id: number, toHand?: boolean): void;
    /** Says so if what we tried to pick up has dropped again. Call once per tick. */
    sayIfNoRoom(): void;
}

/** What the player does with items. It only queues what the next ticks do, and says and sounds what comes of it. */
export function createItemHandling({
    content,
    inventory,
    confirmBox,
    sound,
    say,
    getPointer,
    toGround,
    getPlayed,
}: {
    content: Content;
    inventory: Pick<InventoryPanel, 'isOpen' | 'besideOpens' | 'open'>;
    confirmBox: Pick<ReturnType<typeof createConfirmBox>, 'ask'>;
    sound: Pick<GameSound, 'playOwn'>;
    say: (text: string) => void;
    getPointer: () => Vec2;
    toGround: (screen: Vec2) => Vec2;
    getPlayed: () => PlayedWorld;
}): ItemHandling {
    /** Something in their bag or hand, by its id. */
    const findCarried = ({ inventory: carried }: Actor, id: number): Item | undefined =>
        [carried?.held, ...(carried?.bag ?? []).map(({ item }) => item)].find(
            (item) => item?.id === id,
        );
    /** Asks before something that they have is gone for good. */
    const askAbout = (item: Item, how: Omit<Question, 'about' | 'no'>, go: () => void) => {
        const about = {
            name: getItemName(content, item).name,
            rarity: getShownRarity(content, item),
            isUnique: isUnique(getItemDef(content, item.kind)),
        };
        confirmBox.ask({ about, ...how, no: 'Keep it' }, getPointer(), go);
    };

    /** Hands something in, and asks first if one might come to miss it. */
    const handInOnce = (player: Actor, action: Extract<ItemAction, { type: 'handIn' }>) => {
        const plan = planHandIn(content, getPlayed().session.world, player, action.item);
        if (typeof plan === 'string') {
            const text = describeHandInProblem(plan);
            if (text !== undefined) say(text);
            return;
        }
        const item = findCarried(player, action.item);
        if (!item) return;
        const go = () => {
            // Finishing an outfit has a sound of its own.
            if (plan.outfit === undefined) sound.playOwn('sparkle');
            getPlayed().itemActions.push(action);
        };
        if (!isPrecious(content, item)) {
            go();
            return;
        }
        const text = 'It is used up, and you can’t get it back';
        const isPossible = () => inventory.besideOpens === 'collection';
        askAbout(item, { text, yes: 'Hand it in', isPossible }, go);
    };

    /**
     * Sells something to an item of theirs, and asks first if it is unique. What the collection lacks has its mark, and
     * asking about all of that would mean asking about nearly everything early on.
     */
    const sellOnce = (player: Actor, action: Extract<ItemAction, { type: 'sellTo' }>) => {
        const item = findCarried(player, action.item);
        const isPossible = () => {
            const { player: now, world } = getPlayed().session;
            const plan = now && planItemSale(content, world, now, action);
            return inventory.isOpen && typeof plan === 'object';
        };
        if (!item || !isPossible()) return;
        const go = () => {
            sound.playOwn('sell');
            getPlayed().itemActions.push(action);
        };
        if (isUnique(getItemDef(content, item.kind)))
            askAbout(item, { text: 'You can’t buy it back', yes: 'Sell it', isPossible }, go);
        else go();
    };

    return {
        act(wanted) {
            const { session, itemActions } = getPlayed();
            const { player, world } = session;
            const action: ItemAction =
                wanted.type === 'drop' ? { ...wanted, towards: toGround(getPointer()) } : wanted;
            if (action.type === 'move' && player && !planItemAction(content, world, player, action))
                say('No room for it there');
            if ((action.type === 'equip' || action.type === 'wear') && player) {
                const item =
                    action.type === 'wear'
                        ? player.inventory?.held
                        : findCarried(player, action.item);
                if (item && !isHighEnough(content, getLevel(content, player), item))
                    say(describeProblem('levelTooLow') ?? '');
            }
            if ((action.type === 'sell' || action.type === 'buy') && player) {
                const problem = planTrade(content, world, player, action);
                const text = typeof problem === 'string' && describeProblem(problem);
                if (text) say(text);
                else sound.playOwn(action.type);
            }
            if (action.type === 'handIn' && player) {
                handInOnce(player, action);
                return;
            }
            if (action.type === 'sellTo' && player) {
                sellOnce(player, action);
                return;
            }
            if (LIFTS.has(action.type) && player && planItemAction(content, world, player, action))
                sound.playOwn('pickUp');
            itemActions.push(action);
        },
        pickUp(id, toHand = false) {
            const played = getPlayed();
            const { player, world } = played.session;
            const drop = world.drops.find((other) => other.id === id);
            if (!player || !drop || player.health <= 0) return;
            const { x, y } = drop.position;
            const isFar = Math.hypot(x - player.position.x, y - player.position.y) > PICK_UP_REACH;
            const action = { type: 'pickUp', drop: id, toHand } as const;
            const plan = !isFar && planItemAction(content, world, player, action);
            if (!canPickUp(drop, player, world.tick)) say('It dropped for someone else');
            // Walks there first, and comes back here once it is close.
            else if (isFar) played.walkToGoal.start({ type: 'drop', id, toHand });
            else if (plan) {
                played.itemActions.push(action);
                played.askedFor = { id, droppedAt: drop.droppedAt };
                if (plan.pickedUp !== undefined) sound.playOwn('pickUp');
                if (plan.inventory.held?.id === drop.item.id) inventory.open();
                else if (getWornItems(plan.inventory).some((item) => item.id === drop.item.id))
                    say(`Put on ${getDropName(content, drop)}`);
            }
        },
        sayIfNoRoom() {
            const played = getPlayed();
            if (!played.askedFor) return;
            const { id, droppedAt } = played.askedFor;
            const drop = played.session.world.drops.find((other) => other.id === id);
            // Without room for it, it has dropped again. Only the server knows that of a unique that nobody has
            // discovered.
            if (drop?.droppedAt === droppedAt) return;
            played.askedFor = undefined;
            if (drop) say('Inventory is full');
        },
    };
}
