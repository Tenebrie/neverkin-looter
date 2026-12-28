import { content } from '../content/gameContent.ts';
import type { Activity } from '../net/attention.ts';
import { createAttentionMeter } from './attentionMeter.ts';
import { getAccountInReach } from '../sim/accounts.ts';
import { addLag } from '../net/connection.ts';
import { createMeter } from '../net/meter.ts';

import { getMaxHealth, getName, getRadius, getSize, getTitle } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef, isPlayer } from '../sim/content.ts';
import { isInside } from '../sim/dungeon.ts';
import type { AnyEntityDef, Entity, Screen } from '../sim/entities.ts';
import type { EntityMenu } from './entityMenu.ts';
import {
    WEEKDAYS,
    findMinded,
    findMinder,
    findUsable,
    getEntityDef,
    getPrompt,
    getTalk,
} from '../sim/entities.ts';
import { findRollEnd } from '../sim/movement.ts';
import { getOpenRiftLevel } from '../sim/rift.ts';
import { isInUse } from '../sim/skills.ts';
import type { LevelRange } from '../sim/collection.ts';
import {
    EMPTY_COLLECTION,
    getTierProgress,
    isMissing,
    isPrecious,
    planHandIn,
} from '../sim/collection.ts';
import type { ItemAction } from '../sim/inventory.ts';
import { getWornItems, isHighEnough } from '../sim/inventory.ts';
import { getLevel } from '../sim/levels.ts';
import { canPickUp, findDropInReach, PICK_UP_REACH, planItemAction } from '../sim/loot.ts';
import type { Item } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { planTrade, planItemSale } from '../sim/trading.ts';
import { canRide, isInRideReach } from '../sim/riding.ts';
import type { Actor, SkillSlot, Vec2 } from '../sim/world.ts';
import { PEEK_ITEM_NAMES, SLOTS } from './bindings.ts';
import { isPanelLike } from './elements.ts';
import { createVesselBar } from './bar/vesselBar.ts';
import { profiler } from './profiler/profiler.ts';
import { createProfilerPanel } from './profiler/profilerPanel.ts';
import { createCharacterSheet } from './characterSheet.ts';
import { createCardTable } from './cardTable.ts';
import { createChoiceBox } from './choiceBox.ts';
import { createCollectionPanel } from './collectionPanel.ts';
import type { Question } from './confirmBox.ts';
import { createConfirmBox } from './confirmBox.ts';
import { findLastCharacter, getLastCharacter, rememberCharacter } from './characterChoice.ts';
import { createCharacterScreen } from './characterScreen.ts';
import { createCharacterStage } from './characterStage.ts';
import { getChosenClass } from './chosenClass.ts';
import { guardDoubleClicks } from './clickGuard.ts';
import { createDamageNumbers } from './damageNumbers.ts';
import { createFight } from './fight.ts';
import { getShownRarity } from './shownRarity.ts';
import { createFrameRate } from './frameRate.ts';
import { getItemName, isUnique } from '../sim/affixes.ts';
import { TICK_RATE } from '../sim/config.ts';
import { createDropLabels, getDropName, GROUND_TOOLTIP } from './dropLabels.ts';
import { createLevelBanner } from './levelBanner.ts';
import { createItemTooltip } from './itemTooltip.ts';
import { createFriendBars, describeFriends } from './friendBars.ts';
import { createHitboxOverlay } from './debug/hitboxOverlay.ts';
import { createCollisionOverlay } from './debug/collisionOverlay.ts';
import { createHud, findBoss } from './hud.ts';
import { identify, rememberWindow } from './identity.ts';
import { createInput } from './input.ts';
import { createInventoryPanel } from './inventoryPanel.ts';
import { createKeywordStack } from './keywordStack.ts';
import { createFpsCounter } from './fpsCounter.ts';
import { createLabels } from './labels.ts';
import type { ActorView, ScreenRect } from './render/renderer.ts';
import { DROP_SECONDS } from './render/renderer.ts';
import {
    createAimEase,
    createLockOn,
    createLockOnMark,
    isSteering,
    LOCK_ON_CODES,
    OPPONENT_COLOR,
} from './lockOn.ts';
import { createMenu } from './menu.ts';
import { collectPageErrors } from './pageErrors.ts';
import { createFlatRenderer } from './render/flatRenderer.ts';
import { createThreeRenderer } from './render/three/threeRenderer.ts';
import type { Session } from './session.ts';
import { createSession } from './session.ts';
import { createReportBox } from './reportBox.ts';
import { createOwnBars } from './shownBars.ts';
import { captureScreen, describeInterface } from './reportCapture.ts';
import {
    createTargetFrame,
    findPointedAt,
    getHealingColor,
    isHealable,
    listPickAreas,
} from './targetFrame.ts';
import { createFixedStep } from './timing.ts';
import { getLightLeft } from './view/lightLeft.ts';
import { describeDrops, isUniqueDrop } from './view/dropViews.ts';
import { getClothesSold } from './view/clothesSold.ts';
import { describeEntities } from './view/entityViews.ts';
import { createTerminal } from './terminal/terminal.ts';
import type { GameSound } from './sound/gameSound.ts';
import { createGameSound } from './sound/gameSound.ts';
import { createVoteList } from './sound/voteList.ts';
import type { Terminal } from './terminal/terminal.ts';
import { describeTuned } from './terminal/tuneCommand.ts';
import { shownPose } from './shownPose.ts';
import { tuning } from './tuning.ts';
import { createViewBuilder } from './view/viewBuilder.ts';
import { createToppling } from './view/toppling.ts';
import { createEditMode } from './editMode/editMode.ts';
import { describeHandInProblem, describeProblem } from './tradeText.ts';
import {
    createWalkToGoal,
    getDropDestination,
    getEntityDestination,
    getMountDestination,
} from './walkToGoal.ts';
import { getEntityMenu } from './entityMenu.ts';
import { findClickableUnder, listClickAreas } from './clickableUnder.ts';
import { getServerAddress } from './serverAddress.ts';
import { openWebSocket } from './webSocketClient.ts';
import { createSkillMenu } from './skillMenu.ts';
import { getResourceMeter } from './buffMeters.ts';
import { createPressAim } from './pressAim.ts';
import { isSkillReady, mustWait, repeatsWhileHeld } from './skillReadiness.ts';

declare global {
    interface Window {
        /**
         * Set before the game starts to choose another server or amount of simulated lag. `camera`
         * may be set at any time, for pictures: where the camera is, as seen from whoever it
         * follows, and the height it looks at above them. With `at`, a place in the world instead.
         */
        gameConfig?: {
            server?: string;
            lag?: number;
            camera?: { from: [number, number, number]; height: number; at?: [number, number] };
        };
        /**
         * Lets tests and the console inspect the running game, and run lines in its terminal.
         * Development only.
         */
        game?: Pick<Session, 'world' | 'playerId' | 'paused'> &
            Pick<Terminal, 'run'> & {
                sound: Pick<GameSound, 'counts' | 'listHeard' | 'play' | 'vote'>;
                /** What the client goes by, for tests that change something about it. */
                content: Content;
            };
    }
}

const RECONNECT_MS = 500;
/** How far above a head its label is, in world units. */
const LABEL_GAP = 0.3;
/** How high above the ground the names of items are. */
const DROP_LABEL_HEIGHT = 0.5;
/** How tall the bag of an item on the ground is, in world units. */
const BAG_HEIGHT = 0.4;
/** Further away than this is never on screen. */
const SIGHT = 30;
/** The picture is frozen while paused, except for the terminal, so redraw just often enough to recover from a resize. */
const PAUSED_REDRAW_MS = 1000;
/** A longer gap between frames means we were stalled, such as in a hidden tab. */
const STALL_SECONDS = 0.25;
/** How long a message about saving stays. The menu goes on showing it. */
const SAVE_PROBLEM_SECONDS = 12;

let session: Session;
/** Whether there has been a session yet. */
let isConnected = false;
let focus = { x: 0, y: 0 };

// From the start, for reports.
const getPageErrors = collectPageErrors();
const params = new URLSearchParams(window.location.search);
/** Around an ally to ride on, as around people to talk to. */
const MOUNT_OUTLINE = 0xffe2a8;
const server = getServerAddress();
const lag = Number(params.get('lag') ?? window.gameConfig?.lag ?? 0);

const createRenderer = params.get('renderer') === 'flat' ? createFlatRenderer : createThreeRenderer;
const renderer = await createRenderer(document.body, { content, isWet: params.has('wet') });

guardDoubleClicks();
const input = createInput({
    takesClick: () => approachClicked() || rideOnClick(),
    onSkill: (slot) => rememberAim(slot, 'press'),
});
/** Where on the ground the pointer is, for our player, who may be drawn a little behind. */
const getAimOf = (
    { position: { x, y } }: Actor,
    seen = renderer.screenToGround(input.pointer()),
) => ({
    x: x + seen.x - focus.x,
    y: y + seen.y - focus.y,
});
/** Tells the server whether we are in anything that the world waits for. */
function updateMenu() {
    // A terminal that was open before a reload opens before there is anyone to tell. `connect` does.
    if (!isConnected) return;
    session.setMenu(
        menu.isOpen ||
            skillMenu.isOpen ||
            cardTable.isOpen ||
            reportBox.isOpen ||
            voteList.isOpen ||
            terminal.isOpen ||
            editMode.isOn,
    );
}

const sound = createGameSound(content, {
    getPan: (position) => (renderer.toScreen(position, 1).x / window.innerWidth) * 2 - 1,
    onVote: (name, opinion) => session.voteOnSound(name, opinion),
});

// Before everything else that listens to keys, so that nothing typed into it reaches them.
const terminal = createTerminal(document.body, content, {
    getAccess: () => session?.terminal,
    hasCharacter: () => session?.player !== undefined,
    getEditMode: () => editMode,
    getSound: () => sound,
    getDebugViews: () => ({ collision: collisionOverlay, hitbox: hitboxes }),
    getProfiler: () => profilerPanel,
    send(line, onAnswer) {
        const { x, y } = renderer.screenToGround(input.pointer());
        session.command(line, { x: x - focus.x, y: y - focus.y }, onAnswer);
    },
    isAside: () => reportBox.isOpen || editMode.isTyping,
    onReport: () => {
        if (canReport()) startReport();
    },
    onToggle() {
        updateMenu();
        input.forget();
    },
    onPoint: input.movePointer,
});
const cardTable = createCardTable(document.body, {
    say: (text) => hud.say(text),
    onToggle() {
        updateMenu();
        input.forget();
    },
});
// After the terminal, whose keys come first, and before everything that can be clicked.
const editMode = createEditMode(document.body, {
    isAside: () => reportBox.isOpen,
    onReport: () => {
        if (canReport()) startReport();
    },
    onToggle(isOn) {
        // It works on what is behind the terminal, as it does without it.
        terminal.setShading(!isOn);
        updateMenu();
        input.forget();
        // What was clicked in the bag while the world waited is long past.
        itemActions.length = 0;
    },
});
// Before the skills and the choices, whose numbers it takes while it is open.
const voteList = createVoteList(document.body, sound, {
    onToggle() {
        updateMenu();
        input.forget();
        itemActions.length = 0;
    },
});
// Before everything it covers, so that Escape closes it first.
// Before the menu and the panels, so that Escape closes explanations before it closes those.
createKeywordStack(document.body, () => content);
const frameRate = createFrameRate();
const menu = createMenu(document.body, {
    // There, the player stands still already, and the cards go on by themselves.
    isNeededInHiddenTab: () => !cardTable.isOpen,
    onToggle(open) {
        updateMenu();
        if (open) return;
        // What was clicked meanwhile was only read.
        input.forget();
        itemActions.length = 0;
    },
    onLeave() {
        rememberCharacter(undefined);
        leaveSession();
    },
    // Not only the connection, as the server may run another build by now.
    onPlayHere: () => window.location.reload(),
    onSkills: () => openSkills(),
    frameRate,
    getSound: () => ({
        getVolume: (part) => sound.getVolume(part),
        setVolume: (part, percent) => sound.setVolume(part, percent),
        playSample: () => sound.playOwn('bladeHit'),
    }),
});
const characterStage = createCharacterStage(content);
const characterScreen = createCharacterScreen(document.body, content, {
    onPlay: (id) => session.play(id),
    onDelete(id) {
        if (getLastCharacter() === id) rememberCharacter(undefined);
        session.deleteCharacter(id);
    },
    onCreate: (character) => session.create(character),
});
const damageNumbers = createDamageNumbers(document.body, (ground, height) =>
    renderer.toScreen(ground, height),
);
const labels = createLabels(document.body);
const countFps = createFpsCounter(document.body);
const profilerPanel = createProfilerPanel(document.body);
const hitboxes = createHitboxOverlay(document.body, params.has('hitboxes'));
const collisionOverlay = createCollisionOverlay(document.body);
const hud = createHud(document.body, content);
/** What the player chose from the choices of an entity, to use it with on the next tick. */
let chosen: number | undefined;
const choiceBox = createChoiceBox(document.body, (act) => {
    if (act.type === 'use') chosen = act.choice;
    else if (act.screen === 'shop') inventory.openBeside({ opens: 'shop', shop: act.shop });
    else if (session.player) screens[act.screen](session.player);
});
/** The entity whose menu is open, by its id. */
let asking: number | undefined;
/** What entities can open for the player alone, by its name. Shops are beside the bag as well. */
const screens: Record<Exclude<Screen['opens'], 'shop'>, (player: Actor) => void> = {
    cards: ({ name }) => cardTable.open(name ?? ''),
    locker: () => inventory.openBeside({ opens: 'locker' }),
    collection: () => inventory.openBeside({ opens: 'collection' }),
};
const vesselBar = createVesselBar(document.body, content);
const levelBanner = createLevelBanner(document.body, content);
const characterSheet = createCharacterSheet(document.body, content);
// After the HUD, so that it can make room below the boss.
const targetFrame = createTargetFrame(document.body, content);
const friendBars = createFriendBars(document.body);
// Before the inventory, which it covers.
const skillMenu = createSkillMenu(document.body, content, () => {
    updateMenu();
    input.forget();
});
// Before the inventory, which it covers and closes before.
const confirmBox = createConfirmBox(document.body);
/** What takes an item from where it is. */
const LIFTS: ReadonlySet<ItemAction['type']> = new Set(['take', 'move', 'equip', 'unequip']);
/** What to do with items, one per tick, in order. */
const itemActions: ItemAction[] = [];
const inventory = createInventoryPanel(document.body, content, (wanted) => {
    const { player, world } = session;
    const action: ItemAction =
        wanted.type === 'drop'
            ? { ...wanted, towards: renderer.screenToGround(input.pointer()) }
            : wanted;
    if (action.type === 'move' && player && !planItemAction(content, world, player, action))
        hud.say('No room for it there');
    if ((action.type === 'equip' || action.type === 'wear') && player) {
        const { inventory: carried } = player;
        const item = action.type === 'wear' ? carried?.held : findCarried(player, action.item);
        if (item && !isHighEnough(content, getLevel(content, player), item))
            hud.say(describeProblem('levelTooLow') ?? '');
    }
    if ((action.type === 'sell' || action.type === 'buy') && player) {
        const problem = planTrade(content, world, player, action);
        const text = typeof problem === 'string' && describeProblem(problem);
        if (text) hud.say(text);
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
});
// After the inventory, whose place on the left it takes.
const collectionPanel = createCollectionPanel(document.body, content, () => {
    if (session.player?.inventory?.held) hud.say('Put it in your bag first');
});
/** Hands something in, and asks first if one might come to miss it. */
function handInOnce(player: Actor, action: Extract<ItemAction, { type: 'handIn' }>) {
    const plan = planHandIn(content, session.world, player, action.item);
    if (typeof plan === 'string') {
        const text = describeHandInProblem(plan);
        if (text !== undefined) hud.say(text);
        return;
    }
    const item = findCarried(player, action.item);
    if (!item) return;
    const go = () => {
        // Finishing an outfit has a sound of its own.
        if (plan.outfit === undefined) sound.playOwn('sparkle');
        itemActions.push(action);
    };
    if (!isPrecious(content, item)) {
        go();
        return;
    }
    const text = 'It is used up, and you can’t get it back';
    const isPossible = () => inventory.besideOpens === 'collection';
    askAbout(item, { text, yes: 'Hand it in', isPossible }, go);
}
/**
 * Sells something to an item of theirs, and asks first if it is unique. What the collection lacks has its mark, and asking
 * about all of that would mean asking about nearly everything early on.
 */
function sellOnce(player: Actor, action: Extract<ItemAction, { type: 'sellTo' }>) {
    const item = findCarried(player, action.item);
    const isPossible = () => {
        const now = session.player;
        const plan = now && planItemSale(content, session.world, now, action);
        return inventory.isOpen && typeof plan === 'object';
    };
    if (!item || !isPossible()) return;
    const go = () => {
        sound.playOwn('sell');
        itemActions.push(action);
    };
    if (isUnique(getItemDef(content, item.kind)))
        askAbout(item, { text: 'You can’t buy it back', yes: 'Sell it', isPossible }, go);
    else go();
}
/** Something in their bag or hand, by its id. */
const findCarried = ({ inventory }: Actor, id: number): Item | undefined =>
    [inventory?.held, ...(inventory?.bag ?? []).map(({ item }) => item)].find(
        (item) => item?.id === id,
    );
/** Asks before something that they have is gone for good. */
function askAbout(item: Item, how: Omit<Question, 'about' | 'no'>, go: () => void) {
    const about = {
        name: getItemName(content, item).name,
        rarity: getShownRarity(content, item),
        isUnique: isUnique(getItemDef(content, item.kind)),
    };
    confirmBox.ask({ about, ...how, no: 'Keep it' }, input.pointer(), go);
}
/** Opens the skills in place of the inventory, as there is no room for both. */
function openSkills() {
    if (inventory.isOpen) inventory.toggle();
    if (!skillMenu.isOpen) skillMenu.toggle();
}
type Goal =
    { type: 'drop'; id: number; toHand: boolean } | { type: 'entity' | 'mount'; id: number };
/** Walks to what was clicked. */
const walkToGoal = createWalkToGoal<Goal>(({ type, id }) => {
    const { drops, plainEntities } = session.world;
    if (type === 'drop') {
        const drop = drops.find((other) => other.id === id);
        return drop && getDropDestination(drop);
    }
    if (type === 'mount') {
        const mount = session.world.actors.find((other) => other.id === id);
        return mount && getMountDestination(mount);
    }
    const entity = plainEntities.find((other) => other.id === id);
    return entity && getEntityDestination(entity, getEntityDef(content, entity.kind).reach ?? 0);
});
/** What we last tried to pick up, and when it had dropped then. */
let askedFor: { id: number; droppedAt: number } | undefined;
/** Without room for it, it has dropped again. Only the server knows that of a unique that nobody has discovered. */
const sayIfNoRoom = () => {
    if (!askedFor) return;
    const { id, droppedAt } = askedFor;
    const drop = session.world.drops.find((other) => other.id === id);
    if (drop?.droppedAt === droppedAt) return;
    askedFor = undefined;
    if (drop) hud.say('Inventory is full');
};
/** Picks something up if it can, walking there first if needed, or says why not. */
const pickUp = (id: number, toHand = false) => {
    const { player, world } = session;
    const drop = world.drops.find((other) => other.id === id);
    if (!player || !drop || player.health <= 0) return;
    const { x, y } = drop.position;
    const isFar = Math.hypot(x - player.position.x, y - player.position.y) > PICK_UP_REACH;
    const action = { type: 'pickUp', drop: id, toHand } as const;
    const plan = !isFar && planItemAction(content, world, player, action);
    if (!canPickUp(drop, player, world.tick)) hud.say('It dropped for someone else');
    // Walks there first, and comes back here once it is close.
    else if (isFar) walkToGoal.start({ type: 'drop', id, toHand });
    else if (plan) {
        itemActions.push(action);
        askedFor = { id, droppedAt: drop.droppedAt };
        if (plan.pickedUp !== undefined) sound.playOwn('pickUp');
        if (plan.inventory.held?.id === drop.item.id) inventory.open();
        else if (getWornItems(plan.inventory).some((item) => item.id === drop.item.id))
            hud.say(`Put on ${getDropName(content, drop)}`);
    }
};
// Clicked with the inventory open, it goes in the hand, to be put where it belongs. F is for
// gathering quickly, into the bag.
const groundTooltip = createItemTooltip(document.body, content, GROUND_TOOLTIP);
const dropLabels = createDropLabels(
    document.body,
    (id) => {
        // There they are only read about.
        if (menu.isOpen) return;
        // Going there is what the player wants now, rather than what they pressed before.
        input.forget();
        pickUp(id, inventory.isOpen);
    },
    groundTooltip,
);
const NAMELESS_STORED_AS = 'entailorment-nameless-items';
let areItemsNamed = localStorage.getItem(NAMELESS_STORED_AS) !== 'true';
const reportBox = createReportBox(document.body, () => {
    updateMenu();
    input.forget();
});

const meter = createMeter();
const diagnostics = {
    meter,
    describe: () => ({
        renderer: renderer.name,
        window: `${window.innerWidth}x${window.innerHeight}`,
        pixelRatio: window.devicePixelRatio,
        simulatedLag: lag,
        browser: navigator.userAgent,
        // Browsers offer it only over https or on this computer.
        webgpu: 'gpu' in navigator ? 'offered' : isSecureContext ? 'missing' : 'needs https',
        // Where frames get slow.
        place: session?.world.rift ? `rift ${session.world.rift.level ?? 1}` : 'town',
    }),
};

/** Whether this connection knows which character or class we want, as far as we have said. */
let hasAsked = false;
/** Whether we asked for the last character again, and wait for the answer. */
let isGoingBack = false;
/** Whether we had a player in the last frame. */
let wasPlaying = false;
/** The character that the server let us in with, once we have remembered it. */
let playedCharacter: string | undefined;
/** The opponent under the pointer, as last shown. */
let pointedAt: Actor | undefined;
/** The ally under the pointer, as last shown, if we could heal them. */
let pointedAlly: Actor | undefined;
/** Leaves the game, and connects again at once. */
let leaveSession = () => {};
/** Shots end at the walls of wherever we are, and what rolls at anything solid. */
const createView = () =>
    createViewBuilder(
        content,
        (from, to) => session.ground.findStop(from, to),
        (from, to, radius) => findRollEnd(session.ground, from, to, radius),
    );
let viewBuilder = createView();
/** Why nothing is saved, as last shown. */
let shownSaveProblem: string | undefined;
function connect() {
    const connection = addLag(openWebSocket(identify(server)), lag);
    session = createSession(connection, content, diagnostics);
    isConnected = true;
    updateMenu();
    viewBuilder = createView();
    inventory.startOver();
    sound.startOver();
    if (import.meta.env.DEV)
        window.game = Object.assign(session, { run: terminal.run, sound, content });
    hasAsked = false;
    isGoingBack = false;
    playedCharacter = undefined;
    // Another world may have someone else by the same id.
    pointedAt = undefined;
    pointedAlly = undefined;
    const opened = session;
    let hasLeft = false;
    leaveSession = () => {
        hasLeft = true;
        connection.close();
        cardTable.close();
        skillMenu.close();
        if (inventory.isOpen) inventory.toggle();
        itemActions.length = 0;
        walkToGoal.cancel();
        delete document.body.dataset.ready;
        connect();
    };
    connection.onClose(() => {
        walkToGoal.cancel();
        if (hasLeft) return;
        // The server comes back as another build, which needs its own page.
        if (opened.isRestarting) window.location.reload();
        // Coming back by itself would throw the other tab out, which would do the same. The menu asks.
        else if (!opened.isReplaced)
            setTimeout(() => {
                // In another world, something else may have the id of what was in hand.
                itemActions.length = 0;
                inventory.closeBeside();
                connect();
            }, RECONNECT_MS);
    });
}
connect();

/** Goes straight back in with the last character, after a reload or a lost connection. */
function goBack() {
    const { choice } = session;
    if (!choice || hasAsked) return;
    hasAsked = true;
    const last = findLastCharacter(choice);
    if (last !== undefined) session.play(last);
    isGoingBack = last !== undefined;
}
// A hidden tab draws no frames, and its friends would miss it until someone looks at it.
setInterval(goBack, 1000);

const lockOn = createLockOn();
const fight = createFight(content);
const ownBars = createOwnBars();
const toppling = createToppling(content);
/** The opponent our aim is locked on to, as last shown. */
let lockedOn: Actor | undefined;
/** Where the pointer is for the world, which it leaves as it is while the terminal dims it. */
let worldPointer: Vec2 = input.pointer();
const lockOnMark = createLockOnMark(content);
const aimEase = createAimEase();

/** What an entity asks now, for as long as the player can reach it. Undefined if it asks nothing. */
function getMenu(player: Actor, id: number): EntityMenu | undefined {
    const { world } = session;
    const entity = world.plainEntities.find((other) => other.id === id);
    if (!entity || player.health <= 0) return undefined;
    const def = getEntityDef(content, entity.kind);
    const { x, y } = entity.position;
    const isInReach = getTalk(def)
        ? Math.hypot(x - player.position.x, y - player.position.y) <= (def.reach ?? 0)
        : // What is chosen goes to the thing that the key would use, so nothing else may ask.
          findUsable(content, world, player)?.entity.id === id;
    if (!isInReach) return undefined;
    const openRiftLevel = getOpenRiftLevel(content, world);
    const minding = findMinder(content, world, entity);
    const minder = minding && getEntityDef(content, minding.kind);
    const account = world.accounts?.[player.account ?? -1];
    const isDressedUp = getClothesSold(content, minder ?? def, account).length > 0;
    const collection = account?.collection ?? EMPTY_COLLECTION;
    const getProgress = (rifts: LevelRange) => getTierProgress(content, collection, rifts);
    const { rift } = world;
    const today = WEEKDAYS[new Date().getDay()]!;
    return getEntityMenu(def, { rift, openRiftLevel, minder, isDressedUp, today, getProgress });
}
/** Opens what an entity asks, or what they mind if that is someone. Returns whether it asks anything. */
function openMenu(id: number): boolean {
    const clicked = session.world.plainEntities.find((other) => other.id === id);
    const entity = clicked && findMinded(content, session.world, clicked);
    const asks = session.player && entity && getMenu(session.player, entity.id);
    asking = asks && entity?.id;
    const isRight =
        entity && renderer.toScreen(entity.position, 0).x > window.innerWidth / 2 + AHEAD;
    // Controls take both sides.
    if (asks?.type === 'controls' && inventory.isOpen) inventory.toggle();
    // Across from whoever asks, so that both can be seen. The bag is on the right.
    choiceBox.open(asks, isRight || inventory.isOpen ? 'left' : 'right');
    if (asks) inventory.closeBeside();
    // One stays to talk, wherever one was going.
    if (asks) walkToGoal.cancel();
    return asks !== undefined;
}

/** What it says above who or what is pointed at: a name, or what one would do there, unless the prompt says that. */
function getLabel(player: Actor, { id, kind }: Entity): string {
    const { world } = session;
    const def: AnyEntityDef = getEntityDef(content, kind);
    const name = getTalk(def)?.name;
    if (name !== undefined) return name;
    if (def.isPlain) return '';
    if (findUsable(content, world, player)?.entity.id === id) return '';
    return getPrompt(def, world.rift) ?? '';
}

/** How far to the side someone still counts as straight ahead, in pixels. */
const AHEAD = 70;

/** Where the words of someone go: above them, or if they can't be seen, where they still can be read. */
function placeAbove(bounds: ScreenRect | undefined): Vec2 {
    const { innerWidth: width, innerHeight: height } = window;
    if (!bounds || bounds.left > bounds.right) return { x: width / 2, y: height * 0.7 };
    return {
        x: Math.max(180, Math.min(width - 180, (bounds.left + bounds.right) / 2)),
        y: Math.max(110, Math.min(height - 20, bounds.top - 6)),
    };
}

/** Who or what under the pointer can be used with a click, if clicks are for the world. An opponent there goes first. */
function findClickable(): Entity | undefined {
    const { player, world } = session;
    if (!player || player.health <= 0 || pointedAt) return undefined;
    if (menu.isOpen || terminal.isOpen || editMode.isOn || cardTable.isOpen || voteList.isOpen)
        return undefined;
    const found = findClickableUnder(
        content,
        world.plainEntities,
        input.pointer(),
        (id) => renderer.getScreenBounds(id),
        isInFight,
    );
    return found && !isPanelLike(document.elementFromPoint(input.pointer().x, input.pointer().y))
        ? found
        : undefined;
}
/** Uses who or what was clicked, and walks there first if needed. Returns whether there is any. */
function approachClicked(): boolean {
    // A report still shows who is pointed at, but the game waits for it.
    const clicked = reportBox.isOpen ? undefined : findClickable();
    if (!clicked) return false;
    if (!openMenu(clicked.id)) walkToGoal.start({ type: 'entity', id: clicked.id });
    return true;
}

/** Whom to hop on, by id, or that we want to hop off, until the next tick. */
let rideWish: number | 'off' | undefined;
/** Whether clicks are meant for a fight, as of the last frame. */
let isInFight = false;

/** Whether a click on them has us hop on or off. One who heals them does that first. */
const isMeantToRide = (_content: Content, player: Actor, actor: Actor): boolean =>
    player.ridesOn === actor.id ||
    (canRide(content, session.world.actors, player, actor) &&
        !(isHealable(content, player, actor) && actor.health < getMaxHealth(content, actor)));

/** The ally under the pointer to ride on, or who we ride on already. Never in a fight, where clicks are for skills. */
function findMountUnder(): Actor | undefined {
    const { player } = session;
    if (!player || player.health <= 0 || pointedAt || isInFight || inventory.isOpen)
        return undefined;
    if (menu.isOpen || terminal.isOpen || editMode.isOn || cardTable.isOpen || voteList.isOpen)
        return undefined;
    const at = input.pointer();
    if (isPanelLike(document.elementFromPoint(at.x, at.y))) return undefined;
    return findPointedAt(
        ...([content, player, shownActors, at] as const),
        (ground, height) => renderer.toScreen(ground, height),
        (id) => renderer.getScreenBounds(id),
        isMeantToRide,
    );
}
/** Hops on the ally who was clicked, after walking there if needed, or off. Returns whether there is one. */
function rideOnClick(): boolean {
    const { player } = session;
    const mount = reportBox.isOpen ? undefined : findMountUnder();
    if (!player || !mount) return false;
    if (player.ridesOn === mount.id) rideWish = 'off';
    else if (isInRideReach(player, mount)) rideWish = mount.id;
    else walkToGoal.start({ type: 'mount', id: mount.id });
    return true;
}
/** What the key to interact does about riding, once nothing else is in reach. It also works in a fight. */
function findRideWish(player: Actor): number | 'off' | undefined {
    if (player.ridesOn !== undefined) return 'off';
    const { actors } = session.world;
    return actors.find(
        (actor) => isInRideReach(player, actor) && canRide(content, actors, player, actor),
    )?.id;
}

// The wheel looks closer. The inventory turns what is held with it.
window.addEventListener(
    'wheel',
    ({ target, deltaY, ctrlKey }) => {
        if (ctrlKey || isPanelLike(target) || inventory.isOpen || menu.isOpen || terminal.isOpen)
            return;
        // Mice send large steps, and trackpads many small ones.
        renderer.zoom?.(Math.max(-0.2, Math.min(0.2, -deltaY / 500)));
    },
    { passive: true },
);

/** What the pointer was on for each skill, as long as its key was down. */
const pressAim = createPressAim();
/** Everyone, as last shown. */
let shownActors: readonly Actor[] = [];
function rememberAim(slot: SkillSlot, how: 'press' | 'point') {
    const { player } = session;
    if (!player) return;
    const who = pointedAlly ?? lockedOn ?? pointedAt;
    pressAim[how](slot, {
        at: getAimOf(player, who?.position),
        ...(who && { who: { id: who.id, isAlly: who === pointedAlly } }),
    });
}

/** Whether we walked in the last tick. */
let wasWalking = false;
/** What was asked for in the last tick, and what was in use after it. */
let asked: { slot: SkillSlot; during: string | undefined } | undefined;

const advance = createFixedStep(() => {
    const { player } = session;
    if (!player) return;
    if (menu.isOpen || reportBox.isOpen || voteList.isOpen || cardTable.isOpen) {
        itemActions.length = 0;
        walkToGoal.cancel();
        // Stand still, and keep facing the same way by aiming at our own feet.
        session.tick({ move: { x: 0, y: 0 }, aim: { ...player.position } });
        return;
    }
    if (terminal.isOpen || editMode.isOn) {
        walkToGoal.cancel();
        // Stands still, as above. Commands are told where the pointer is, see `send`.
        const item = itemActions.shift();
        const aim = { ...player.position };
        session.tick({ move: { x: 0, y: 0 }, aim, ...(item && { item }) });
        return;
    }
    // The server can start it before we would, such as when it knows that the last one was interrupted.
    if (asked && player.action?.skill !== asked.during && isInUse(content, player, asked.slot)) {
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
    if (wanted.x !== 0 || wanted.y !== 0 || skill !== undefined) walkToGoal.cancel();
    sayIfNoRoom();
    const walk = walkToGoal.step(player, session.ground, getRadius(content, player));
    let clicked: number | undefined;
    if (walk?.type === 'arrive') {
        const { goal } = walk;
        if (goal.type === 'drop') pickUp(goal.id, goal.toHand);
        else if (goal.type === 'mount') rideWish = goal.id;
        else if (!openMenu(goal.id)) clicked = goal.id;
    }
    if (walk?.type === 'giveUp') hud.say("Can't get there");
    const move = walk?.type === 'walk' ? walk.move : wanted;
    // Whoever sets off is done at the shop or the locker. One who still walked as it opened isn't.
    const isWalking = move.x !== 0 || move.y !== 0;
    if (isWalking && !wasWalking && inventory.isBesideOpen) inventory.leaveBeside();
    wasWalking = isWalking;
    // The camera trails the simulation by a fraction of a tick. Aiming relative to the camera's
    // focus keeps that from making the player's facing jitter. Walking to an item, we look ahead.
    const [ally, locked] = isSteering(content, player) ? [] : [pointedAlly, lockedOn];
    const seen = aimEase.update(focus, locked?.position, renderer.screenToGround(input.pointer()));
    const { x, y } = player.position;
    // Whoever stands and reads a menu keeps facing the same way, by aiming at their own feet.
    const isBrowsing =
        (inventory.isOpen || skillMenu.isOpen || choiceBox.isOpen) &&
        !(move.x || move.y || skill !== undefined || player.action || locked || ally);
    // An ally to heal goes before whoever we are locked on to, and walking.
    const live =
        walk?.type === 'walk' && !locked && !ally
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
            const actor = shownActors.find((one) => one.id === id && one.health > 0);
            return actor && getAimOf(player, actor.position);
        },
    );
    const allyId = kept ? kept.who?.isAlly && kept.who.id : ally?.id;
    const before = player.action;
    // Picking up is up to the client, so it can be seen at once.
    let interact = input.interact();
    // Whoever is at a shop or the locker is done there, before anything else.
    if (interact && inventory.isBesideOpen) {
        inventory.leaveBeside();
        interact = false;
    }
    const drop = interact && findDropInReach(session.world.drops, player, session.world.tick);
    if (drop) {
        pickUp(drop.id);
        interact = false;
    }
    const used = interact && player.health > 0 && findUsable(content, session.world, player);
    if (used && openMenu(used.entity.id)) interact = false;
    if (interact && !used && player.health > 0) rideWish ??= findRideWish(player);
    const wish = rideWish;
    rideWish = undefined;
    const choice = chosen;
    chosen = undefined;
    const item = itemActions.shift();
    const skillChoice = skillMenu.takeChoice();
    session.tick({
        move,
        aim: kept?.at ?? live,
        ...(typeof allyId === 'number' && { ally: allyId }),
        ...(skill !== undefined && { skill }),
        ...((interact || choice !== undefined) && { interact: true }),
        ...(clicked !== undefined && { interact: clicked }),
        ...(choice !== undefined && { choice }),
        ...(wish !== undefined && { ride: wish }),
        ...(item && { item }),
        ...(skillChoice && { skillChoice }),
    });
    const { action } = player;
    asked = skill === undefined ? undefined : { slot: skill, during: action?.skill };
    if (skill === undefined || action === before) return;
    if (isInUse(content, player, skill)) {
        input.used(skill);
        pressAim.start(skill);
        vesselBar.use(skill);
    }
});

/** `margin` is how many pixels beyond the edges of the window still count. */
const isInSight = (position: Vec2, margin = 0): boolean => {
    if (Math.hypot(position.x - focus.x, position.y - focus.y) > SIGHT) return false;
    const { x, y } = renderer.toScreen(position, 1);
    return (
        Math.min(x, y) >= -margin &&
        x <= window.innerWidth + margin &&
        y <= window.innerHeight + margin
    );
};

/** Names of items are wider than what they belong to. */
const LABEL_MARGIN = 300;
/** What has landed, so that its name shows. */
let landed: ReadonlySet<number> = new Set();
/** What people in town say on their own, and until when, in ticks. */
const remarks = new Map<number, { text: string; until: number }>();
const REMARK_TICKS = 4 * TICK_RATE;
/** The items on the ground whose names are in sight, by id. */
let seenItems: readonly number[] = [];
/** Who in town looks at which player, and until when, in ticks. */
const staring = new Map<number, { actor: number; until: number }>();

const measureAttention = createAttentionMeter((attention) => session.tellAttention(attention));
/** Without touching anything for this long, someone who stands still is idle. */
const IDLE_MS = 5000;
let touchedAt = 0;
for (const type of ['keydown', 'pointermove', 'pointerdown', 'wheel'])
    window.addEventListener(type, () => (touchedAt = performance.now()), { capture: true });

/** What the player is busy with, for their analytics. */
function getActivity({ velocity }: Actor): Activity {
    if (!document.hasFocus()) return 'away';
    if (cardTable.isOpen) return 'cards';
    if (menu.isOpen || terminal.isOpen || reportBox.isOpen || voteList.isOpen || editMode.isOn)
        return 'menu';
    if (choiceBox.isOpen) return 'talk';
    if (skillMenu.isOpen) return 'skills';
    if (inventory.isOpen) return inventory.besideOpens ?? 'inventory';
    if (isInFight) return 'fight';
    if (Math.hypot(velocity.x, velocity.y) > 0.1) return 'walk';
    return performance.now() - touchedAt > IDLE_MS ? 'idle' : 'stand';
}

let lastTime = performance.now();
/** Whether a report from before a reload has had its chance to go on. */
let resumedReport = false;
let lastDraw = -Infinity;
/** The picture of the report being written, which may still be taken when the next one starts. */
let reportPicture: Promise<unknown> | undefined;

/** Whether there is anything to report: the game, or the choice of a character. */
const canReport = () =>
    (session.player !== undefined || (session.choice !== undefined && !isGoingBack)) &&
    !reportBox.isOpen;

/** Takes a picture of the game and the interface at once, then asks what happened. */
function startReport() {
    const ui = describeInterface(content, {
        player: session.player,
        panels: {
            ...{ inventory: inventory.isOpen, menu: menu.isOpen, choice: choiceBox.isOpen },
            skills: skillMenu.isOpen,
            terminal: terminal.isOpen,
            characters: session.choice !== undefined,
        },
        pointedAt,
        lockedOn,
        hitboxes: hitboxes.isOn,
    });
    const tuned = describeTuned(tuning);
    const edits = editMode.describe();
    const hideNotes = editMode.showNotes();
    // Alone, the world waits as it is in the picture until the report has been sent.
    session.setMenu(true);
    // Even while paused, so that the picture is taken at once.
    lastDraw = -Infinity;
    void renderer.capture().then((scene) => {
        // Before the box opens, which the picture leaves out all the same.
        const picture = captureScreen(
            scene,
            (element) => element.id === 'report' || element.matches('#edit-mode .lit'),
        );
        reportPicture = picture;
        void picture.then(hideNotes);
        reportBox.open((note) => {
            const client = {
                ...diagnostics.describe(),
                url: window.location.href,
                errors: getPageErrors(),
                ...(tuned.length > 0 && { tuned }),
                ...(edits.length > 0 && { edits }),
            };
            void picture.then(async ({ image, ...capture }) => {
                const name = await session.report({
                    note,
                    image,
                    client,
                    ui: { ...ui, ...capture },
                });
                const without = capture.capture === 'plain' ? ', without the interface' : '';
                hud.say(
                    name === null ? 'The report was not saved' : `Report saved: ${name}${without}`,
                );
            });
        });
        void picture.then(({ capture }) => {
            if (capture === 'plain' && reportPicture === picture)
                reportBox.mention('The picture shows the game without the interface');
        });
    });
}

/** Where the pointer was in the last picture. */
let readAt: Vec2 = { x: 0, y: 0 };
const isOnPanel = ({ x, y }: Vec2) => isPanelLike(document.elementFromPoint(x, y));

function frame(time: number) {
    // First, so that an error in one frame doesn't stop the game, which could then not be reported.
    requestAnimationFrame(frame);
    if (!frameRate.isDue(time)) return;
    profiler.frame(() => runFrame(time));
}

function runFrame(time: number) {
    const { paused, player } = session;
    countFps(time);
    if (session.window !== undefined) rememberWindow(session.window);
    goBack();
    const { choice } = session;
    // Then it has to be chosen after all.
    if (choice?.refused) isGoingBack = false;
    const wantsReport = input.report();
    // What was pressed while choosing a character, or without a connection, isn't meant for the game.
    if (!player || !wasPlaying) input.forget();
    if (player && !wasPlaying) characterScreen.clear(session.character);
    wasPlaying = player !== undefined;
    if (player && session.character !== playedCharacter) {
        playedCharacter = session.character;
        rememberCharacter(playedCharacter);
    }
    // One that was played before keeps its class.
    if (player && !hasAsked) {
        hasAsked = true;
        const wanted = getChosenClass();
        const isGiven = session.character === undefined && !session.isBack;
        if (isGiven && wanted !== undefined && wanted !== player.kind) session.chooseClass(wanted);
    }
    if (session.terminal) editMode.allow(session.terminal.game);
    const gap = Math.max(0, time - lastTime) / 1000;
    // Don't make up for a stall. The server would have to work through all those late inputs.
    const elapsed = paused || gap > STALL_SECONDS ? 0 : gap * session.speed;
    lastTime = time;
    if (!paused) meter.record('frameMs', gap * 1000);
    if (input.inventory() && player && !menu.isOpen) {
        skillMenu.close();
        inventory.toggle();
    }
    if (input.skills() && player && !menu.isOpen) {
        if (skillMenu.isOpen) skillMenu.close();
        else openSkills();
    }
    // The same key names the affixes in tooltips.
    document.body.toggleAttribute('data-naming', input.isHeld(PEEK_ITEM_NAMES.codes));
    if (input.itemNames() && !menu.isOpen) {
        areItemsNamed = !areItemsNamed;
        localStorage.setItem(NAMELESS_STORED_AS, `${!areItemsNamed}`);
        hud.say(
            areItemsNamed
                ? 'Item names shown'
                : `Item names hidden. Hold ${PEEK_ITEM_NAMES.label} to see them`,
        );
    }
    if (wantsReport && canReport()) startReport();
    // A report that was being written when the page reloaded goes on, with a new picture.
    else if (!resumedReport && reportBox.hasDraft && canReport()) startReport();
    resumedReport ||= canReport() || reportBox.isOpen;
    // The world waits meanwhile, but what is arranged there shows at once.
    if (paused && skillMenu.isOpen) {
        const skillChoice = skillMenu.takeChoice();
        if (skillChoice && player)
            session.tick({ move: { x: 0, y: 0 }, aim: { ...player.position }, skillChoice });
    }
    const amount = profiler.time('game', () => advance(elapsed));
    const { rift: openRift } = session.world;
    const isFarAway = openRift !== null && !!player && isInside(openRift.dungeon, player.position);
    // Alone, nobody has to be asked, so it says so before the server does.
    const isAlone = session.world.actors.every(
        (actor) => actor.id === player?.id || !isPlayer(content, actor),
    );
    const isPaused = paused || (menu.isOpen && isAlone);
    // Nothing in the world makes a sound while it is paused, but the player may ask for one, such as to vote on it.
    const isPlaceQuiet = isPaused && !menu.isAtSettings;
    sound.setAside(!player || cardTable.isOpen ? 'all' : isPlaceQuiet ? 'place' : 'nothing');
    profiler.begin('panels');
    menu.show({
        connected: player !== undefined && !session.isWaiting && !session.isReplaced,
        isReplaced: session.isReplaced,
        paused: isPaused,
        isChoosing: choice !== undefined && !isGoingBack,
        canLeave: session.character !== undefined && !isFarAway,
        saveProblem: session.saveProblem,
    });
    characterScreen.show(isGoingBack ? undefined : choice, session.saveProblem);
    characterScreen.paint(time);
    skillMenu.paint(time);
    profiler.end();
    const { figure } = characterScreen;
    if (!player && figure)
        renderer.render(characterStage.view(figure, characterScreen.turn, time / 1000));
    if (player && session.saveProblem !== shownSaveProblem) {
        shownSaveProblem = session.saveProblem;
        hud.say(shownSaveProblem ?? 'The game is saved again', SAVE_PROBLEM_SECONDS);
    }

    // Also without a player, as a lost connection ends every talk.
    if (choiceBox.isOpen) {
        const canAsk = player && !menu.isOpen;
        const asks = canAsk && asking !== undefined ? getMenu(player, asking) : undefined;
        choiceBox.update(asks, performance.now());
    }

    // What is done in the terminal shows right away, such as another light, and so do the tooltips
    // that are to be edited.
    const pointer = input.pointer();
    // Whoever is pointed at can be read about while paused.
    const isReading = menu.isOpen && (pointer.x !== readAt.x || pointer.y !== readAt.y);
    const isStill = paused && !terminal.isOpen && !editMode.isOn && !skillMenu.isOpen && !isReading;
    if (player && (!isStill || time - lastDraw >= PAUSED_REDRAW_MS)) {
        lastDraw = time;
        readAt = { ...pointer };
        const shown = profiler.time('game', () => session.frame(elapsed, amount));
        shownActors = shown.actors;
        profiler.time('view', () => viewBuilder.record(shown.events, shown.time, player.id));
        const isFighting = fight.update(player, shown.actors, shown.events, shown.time);
        isInFight = isFighting;
        for (const event of shown.events)
            if (event.type === 'discovery')
                hud.announceDiscovery(getItemDef(content, event.kind).name);
            else if (event.type === 'betWon') inventory.flash(event.item, event.rarity);
            else if (event.type === 'craft') inventory.flash(event.item, 'memento');
            else if (event.type === 'stare') {
                const { entity, actor, ticks, says } = event;
                staring.set(entity, { actor, until: shown.time + ticks });
                if (says !== undefined)
                    remarks.set(entity, { text: says, until: shown.time + REMARK_TICKS });
            } else if (event.type === 'grab') {
                remarks.set(event.keeper, { text: event.says, until: shown.time + REMARK_TICKS });
                if (event.actor !== player.id) continue;
                const { name } = getItemName(content, event.item);
                hud.say(`${name} is on their shelf now, for ${event.price} scrap`);
            } else if (event.type === 'levelUp' && event.actor === player.id)
                levelBanner.announce(player, event.from, event.level);
            else if (event.type === 'outfitFinished' && event.actor === player.id)
                collectionPanel.celebrate(event.outfit);
        focus = shown.actors.find(({ id }) => id === player.id)?.position ?? focus;
        const drawStart = performance.now();
        const { plainEntities, drops, ties } = shown;
        for (const [id, { until }] of staring) if (until < shown.time) staring.delete(id);
        const stares = new Map(
            [...staring].flatMap(([id, { actor }]) => {
                const at = shown.actors.find((one) => one.id === actor)?.position;
                return at ? [[id, at] as const] : [];
            }),
        );
        const { rift, tick } = session.world;
        const isInRift = rift !== null && isInside(rift.dungeon, focus);
        const { view, toppled, dropViews } = profiler.time('view', () => {
            const view = viewBuilder.view(shown.actors, focus, shown.time, ties);
            const toppled = toppling.update(rift, shown.actors, shown.events, shown.time);
            return { view, toppled, dropViews: describeDrops(content, drops, shown.time) };
        });
        const { events, actors, time: shownTime } = shown;
        const heard = {
            events,
            actors,
            drops: dropViews.drops,
            items: drops,
            rift,
            riftsClosed: session.world.riftsClosed ?? 0,
            time: shownTime,
            toppled,
        };
        // As they were drawn last, a frame ago.
        const getFeetDown = (id: number) => renderer.getFeetDown?.(id);
        profiler.time('sound', () => sound.hear({ ...heard, self: player.id, getFeetDown }, focus));
        // Before drawing, so that the mark is under whoever was just locked on to.
        const isLooking = !inventory.isOpen && !skillMenu.isOpen;
        const toScreen = (ground: Vec2, height: number) => renderer.toScreen(ground, height);
        const getBounds = (id: number) => renderer.getScreenBounds(id);
        profiler.begin('pointer');
        if (!terminal.isShading) worldPointer = input.pointer();
        /** Not once we are elsewhere, such as back in town after dying. */
        const isInWindow = (actor: Actor | undefined) => {
            if (!actor) return false;
            const { x, y } = toScreen(actor.position, 0);
            return x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight;
        };
        const isUnder = isLooking
            ? findPointedAt(content, player, shown.actors, worldPointer, toScreen, getBounds)
            : undefined;
        // In the menu, the last one stays, so that the pointer can go to what it says about them.
        const isKept = menu.isOpen && (!isUnder || isOnPanel(pointer)) && isInWindow(pointedAt);
        const kept = isKept ? pointedAt : isUnder;
        const pointedAtId = editMode.keepPointedAt(kept?.id, time);
        pointedAt = shown.actors.find(({ id }) => id === pointedAtId);
        pointedAlly =
            isLooking && !menu.isOpen && !terminal.isOpen
                ? findPointedAt(
                      ...([content, player, shown.actors, worldPointer] as const),
                      ...([toScreen, getBounds, isHealable] as const),
                  )
                : undefined;
        const clickable = findClickable();
        const mount = clickable ? undefined : findMountUnder();
        hitboxes.show(() => [
            ...listPickAreas(content, player, shown.actors, toScreen, getBounds).map(
                ({ actor, area }) => ({ area, isPicked: actor === pointedAt }),
            ),
            ...listClickAreas(content, plainEntities, getBounds, isInFight).map(
                ({ entity, area }) => ({
                    ...{ area, isPicked: entity.id === clickable?.id },
                }),
            ),
        ]);
        collisionOverlay.show(
            { ground: session.ground, radius: getRadius(content, player), from: focus },
            walkToGoal.destination,
            renderer.screenToGround(worldPointer),
            toScreen,
        );
        const isHeld = isLooking && !menu.isOpen && !terminal.isOpen && input.isHeld(LOCK_ON_CODES);
        lockedOn = lockOn.update(isHeld && !isSteering(content, player), pointedAt, shown.actors);
        const outline = pointedAlly ? getHealingColor(content, player) : OPPONENT_COLOR;
        // An ally to heal goes first here too, and has a mark while a skill is held, as opponents have.
        const marked = pointedAlly ? (isHeld ? pointedAlly : undefined) : lockedOn;
        const mark = lockOnMark.update(marked, outline, view.time);
        const aimedAt = pointedAlly ?? lockedOn ?? pointedAt;
        profiler.end();
        // Only our own, as that of others is for them to look after.
        const resource = getResourceMeter(content, player);
        const showOwn = (actor: ActorView): ActorView => ({
            ...shownPose.apply(actor, view.time),
            ...(resource && { resource }),
            barsShown: ownBars.update(actor, isInRift || isFighting, gap),
        });
        renderer.render({
            ...view,
            actors: view.actors
                .map((actor) => (actor.id === aimedAt?.id ? { ...actor, outline } : actor))
                .map((actor) =>
                    actor.id === mount?.id ? { ...actor, outline: MOUNT_OUTLINE } : actor,
                )
                .map((actor) => (actor.id === player.id ? showOwn(actor) : actor)),
            entities: describeEntities(content, plainEntities, {
                pointedAt: clickable?.id,
                account: session.world.accounts?.[player.account ?? -1],
                stares,
            }),
            drops: dropViews.drops.map((drop) =>
                drop.id === dropLabels.pointedAt ? { ...drop, isPointedAt: true } : drop,
            ),
            effects: [...view.effects, ...dropViews.effects],
            rift,
            isInRift,
            dimmed: isInRift ? getLightLeft(content, shown.actors) : 1,
            toppled,
            ...(mark && { lockOn: mark }),
        });
        profiler.begin('labels');
        /** Whose a drop is, as the friends' bars call them. */
        const getOwnerName = (id: number | undefined) => {
            const owner = shown.actors.find((actor) => actor.id === id);
            return owner ? getName(content, owner) : 'Another player';
        };
        /** Where its bag is in the window. A little wider than it looks, as it is small. */
        const getBagSpot = (position: Vec2) => {
            const middle = renderer.toScreen(position, BAG_HEIGHT / 2);
            const top = renderer.toScreen(position, BAG_HEIGHT);
            return { ...middle, radius: Math.max(28, (middle.y - top.y) * 4.5) };
        };
        const isPeeking = input.isHeld(PEEK_ITEM_NAMES.codes);
        // In the air, a name would only be in the way of seeing it fly. What hops on the spot keeps it, so that
        // one can go on trying to pick it up.
        landed = new Set(
            dropViews.drops.flatMap(({ id, age, position, from }) => {
                const isInPlace = position.x === from.x && position.y === from.y;
                return age >= DROP_SECONDS || (isInPlace && landed.has(id)) ? [id] : [];
            }),
        );
        const areNamed = areItemsNamed || isPeeking;
        const named = drops.filter((drop) => landed.has(drop.id) && isInSight(drop.position, 0));
        seenItems = areNamed ? named.map(({ item }) => item.id) : [];
        const own = session.world.accounts?.[player.account ?? -1];
        const { collection = EMPTY_COLLECTION } = own ?? {};
        dropLabels.show(
            drops.flatMap((drop) =>
                landed.has(drop.id) && isInSight(drop.position, LABEL_MARGIN)
                    ? [
                          {
                              id: drop.id,
                              item: drop.item,
                              text: getDropName(content, drop),
                              rarity: getShownRarity(content, drop.item),
                              isUnique: isUniqueDrop(content, drop),
                              // One that nobody has found, they have never handed in.
                              isMissing:
                                  drop.unidentified !== undefined ||
                                  isMissing(content, collection, drop.item.kind),
                              ...(drop.unidentified && { unidentified: drop.unidentified }),
                              at: renderer.toScreen(drop.position, DROP_LABEL_HEIGHT),
                              bag: getBagSpot(drop.position),
                              isReserved: !canPickUp(drop, player, tick),
                              ...(!canPickUp(drop, player, tick) && {
                                  owner: getOwnerName(drop.owner),
                              }),
                          },
                      ]
                    : [],
            ),
            getActorDef(content, player).body,
            player,
            {
                isAiming: pointedAt !== undefined,
                isBusy: isHeld || lockedOn !== undefined,
                isFighting: isFighting && !isPeeking,
                isNameless: !areNamed,
            },
        );
        damageNumbers.show(viewBuilder.damageNumbers(shown.time));
        const talking = choiceBox.says === undefined ? undefined : asking;
        for (const [id, { until }] of remarks) if (until < shown.time) remarks.delete(id);
        const labelled = plainEntities.filter(
            ({ id }) => id === clickable?.id || id === talking || remarks.has(id),
        );
        labels.show([
            ...labelled.map((entity) => {
                const { id } = entity;
                return {
                    id,
                    // While they talk, it is in their menu.
                    text: id === talking ? '' : getLabel(player, entity),
                    says: id === talking ? choiceBox.says : remarks.get(id)?.text,
                    at: placeAbove(renderer.getScreenBounds(id)),
                };
            }),
            ...(mount
                ? [
                      {
                          // No other label has it.
                          id: -mount.id,
                          text: player.ridesOn === mount.id ? 'Hop off' : 'Ride',
                          at: placeAbove(renderer.getScreenBounds(mount.id)),
                      },
                  ]
                : []),
            ...shown.actors.flatMap((actor) => {
                const { id, position, label } = actor;
                // Those with a title have it at the top of the screen.
                if (label === undefined || getTitle(content, actor) !== undefined) return [];
                const height =
                    (getActorDef(content, actor).model?.height ?? 0) * getSize(content, actor);
                return [{ id, text: label, at: renderer.toScreen(position, height + LABEL_GAP) }];
            }),
        ]);
        profiler.end();
        profiler.begin('panels');
        inventory.show(player, own, (screen) =>
            getAccountInReach(content, session.world, player, screen),
        );
        const isAtTailor = inventory.besideOpens === 'collection';
        collectionPanel.show(isAtTailor ? collection : undefined, time);
        confirmBox.paint(time);
        // There is no room for it next to what else is open.
        const isAlone = !inventory.isBesideOpen && !choiceBox.isOpen;
        characterSheet.show(player, inventory.isOpen && isAlone);
        skillMenu.show(player);
        profiler.end();
        profiler.begin('skillBar');
        for (const slot of input.presses()) if (!menu.isOpen) vesselBar.press(slot);
        // What is done in the terminal shows in it at once, while the world waits.
        vesselBar.show(player, terminal.isOpen ? Math.min(gap, STALL_SECONDS) : elapsed);
        profiler.end();
        profiler.begin('hud');
        const boss = findBoss(content, player, shown.actors);
        // What a boss goes through matters all the time, not only to whoever points at it.
        const target = pointedAlly ?? lockedOn ?? pointedAt ?? boss;
        targetFrame.show(
            target,
            (lockedOn !== undefined && !pointedAlly) || menu.isOpen,
            boss !== undefined && target?.id === boss.id,
        );
        friendBars.show(describeFriends(content, player, shown.actors, rift, isInSight));
        hud.show({
            player,
            boss,
            world: { ...session.world, plainEntities, drops },
            healthGhostOf: (id) => viewBuilder.healthGhostOf(id),
            isBesideOpen: inventory.isBesideOpen,
        });
        profiler.end();
        meter.record('drawMs', performance.now() - drawStart);
        document.body.dataset.ready = 'true';
    }
    if (player)
        measureAttention(gap, {
            activity: getActivity(player),
            read: (groundTooltip.about ?? inventory.readAbout)?.id,
            seen: seenItems,
        });
}
requestAnimationFrame(frame);
