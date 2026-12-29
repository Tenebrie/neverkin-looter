import { content } from '../content/gameContent.ts';
import { isPlayer } from '../sim/content.ts';
import { isInside } from '../sim/dungeon.ts';
import type { Screen } from '../sim/entities.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { addLag } from '../net/connection.ts';
import { createVesselBar } from './bar/vesselBar.ts';
import { PEEK_ITEM_NAMES } from './bindings.ts';
import { createCameraFocus } from './cameraFocus.ts';
import { createCardTable } from './cardTable.ts';
import { createChangesPanel } from './changelog/changesPanel.ts';
import { getLastCharacter, rememberCharacter } from './characterChoice.ts';
import { followCharacter, getOpenChoice, goBack } from './characterEntry.ts';
import { createCharacterScreen } from './characterScreen.ts';
import { createCharacterSheet } from './characterSheet.ts';
import { createCharacterStage } from './characterStage.ts';
import { createChoiceBox } from './choiceBox.ts';
import { guardDoubleClicks } from './clickGuard.ts';
import { createCollectionPanel } from './collectionPanel.ts';
import { createConfirmBox } from './confirmBox.ts';
import { createDamageNumbers } from './damageNumbers.ts';
import { createCollisionOverlay } from './debug/collisionOverlay.ts';
import { createHitboxOverlay } from './debug/hitboxOverlay.ts';
import { createDropLabels, GROUND_TOOLTIP } from './dropLabels.ts';
import { createDropNames } from './dropNames.ts';
import { createEditMode } from './editMode/editMode.ts';
import { isPanelLike } from './elements.ts';
import { createEntityTalk } from './entityTalk.ts';
import { tellNews } from './eventNews.ts';
import { createFpsCounter } from './fpsCounter.ts';
import { createFrameRate } from './frameRate.ts';
import { createHealthEdge } from './healthEdge.ts';
import { createFriendBars } from './friendBars.ts';
import { exposeGame } from './gameWindow.ts';
import { createHud } from './hud.ts';
import { identify, rememberWindow } from './identity.ts';
import { createInput } from './input.ts';
import { createInventoryPanel } from './inventoryPanel.ts';
import { createItemHandling } from './itemHandling.ts';
import { createItemTooltip } from './itemTooltip.ts';
import { createKeywordStack } from './keywordStack.ts';
import { createLabels } from './labels.ts';
import { createLevelBanner } from './levelBanner.ts';
import { createMenu } from './menu.ts';
import type { Panel } from './openPanels.ts';
import { createOpenPanels } from './openPanels.ts';
import { createPageDiagnostics } from './pageDiagnostics.ts';
import { collectPageErrors } from './pageErrors.ts';
import type { PlayedWorld } from './playedWorld.ts';
import { createPlayedWorld } from './playedWorld.ts';
import { createPlayerActivity } from './playerActivity.ts';
import { createPlayerTick } from './playerTick.ts';
import { createAimCursor } from './aimCursor.ts';
import { createPointerTargets } from './pointerTargets.ts';
import { profiler } from './profiler/profiler.ts';
import { createHitsPanel } from './hitsPanel.ts';
import { tuning } from './tuning.ts';
import { createProfilerPanel } from './profiler/profilerPanel.ts';
import { createFlatRenderer } from './render/flatRenderer.ts';
import { checkCustomEffects } from './view/customEffects.ts';
import { createThreeRenderer } from './render/three/threeRenderer.ts';
import { createReportBox } from './reportBox.ts';
import { createReporting } from './reporting.ts';
import { getServerAddress } from './serverAddress.ts';
import { createSession } from './session.ts';
import { createSkillMenu } from './skillMenu.ts';
import { createGameSound } from './sound/gameSound.ts';
import { createVoteList } from './sound/voteList.ts';
import { createTargetFrame } from './targetFrame.ts';
import { createTerminal } from './terminal/terminal.ts';
import { createFixedStep } from './timing.ts';
import { openWebSocket } from './webSocketClient.ts';
import { createWorldInterface } from './worldInterface.ts';
import { createWorldPicture } from './worldPicture.ts';
import { createWorldConnection } from './worldConnection.ts';

/** The picture is frozen while paused, except for the terminal, so redraw just often enough to recover from a resize. */
const PAUSED_REDRAW_MS = 1000;
/** A longer gap between frames means we were stalled, such as in a hidden tab. */
const STALL_SECONDS = 0.25;
/** How long a message about saving stays. The menu goes on showing it. */
const SAVE_PROBLEM_SECONDS = 12;

// From the start, for reports.
const getPageErrors = collectPageErrors();
const params = new URLSearchParams(window.location.search);
const server = getServerAddress();
const lag = Number(params.get('lag') ?? window.gameConfig?.lag ?? 0);

checkCustomEffects(content);
const createRenderer = params.get('renderer') === 'flat' ? createFlatRenderer : createThreeRenderer;
const renderer = await createRenderer(document.body, { content, isWet: params.has('wet') });
const camera = createCameraFocus(renderer);

const diagnostics = createPageDiagnostics(renderer, lag, () => connection.played?.session);
const { meter } = diagnostics;

/** Connects at the end, once everything is there that it is shown in. */
const connection = createWorldConnection({
    open: () => addLag(openWebSocket(identify(server)), lag),
    enter: (opened) => createPlayedWorld(content, createSession(opened, content, diagnostics)),
    onConnected({ session }) {
        tellIfWaiting();
        inventory.startOver();
        sound.startOver();
        if (import.meta.env.DEV) exposeGame(session, { run: terminal.run, sound, content });
    },
    onLeaving() {
        panels.close('onLeaving');
        delete document.body.dataset.ready;
    },
    onReconnecting: () => panels.close('onReconnecting'),
    // It needs its own page.
    onRestarted: () => window.location.reload(),
});
/** What is played now. Ask anew each time, as another connection brings another. */
const getPlayed = (): PlayedWorld => {
    if (!connection.played) throw new Error('There is no connection yet');
    return connection.played;
};
const say = (text: string) => hud.say(text);

/** Every panel, for `openPanels.ts`, which knows what each of them means for the game. */
const describeBeside = (opens: Exclude<Screen['opens'], 'cards'>): Panel => ({
    isOpen: () => inventory.besideOpens === opens,
    onLeaving: () => inventory.closeBeside(),
    // In another world, something else may have the id of what was in hand.
    onReconnecting: () => inventory.closeBeside(),
});
const panels = createOpenPanels({
    cards: {
        isOpen: () => cardTable.isOpen,
        onLeaving: () => cardTable.close(),
        onReconnecting: 'stays',
    },
    // It closes itself while a character is chosen.
    menu: { isOpen: () => menu.isOpen, onLeaving: 'stays', onReconnecting: 'stays' },
    terminal: { isOpen: () => terminal.isOpen, onLeaving: 'stays', onReconnecting: 'stays' },
    edits: { isOpen: () => editMode.isOn, onLeaving: 'stays', onReconnecting: 'stays' },
    report: { isOpen: () => reportBox.isOpen, onLeaving: 'stays', onReconnecting: 'stays' },
    votes: { isOpen: () => voteList.isOpen, onLeaving: 'stays', onReconnecting: 'stays' },
    changes: { isOpen: () => changesPanel.isOpen, onLeaving: 'stays', onReconnecting: 'stays' },
    // In another world, yes could be about something else by the same id.
    confirm: {
        isOpen: () => confirmBox.isOpen,
        onLeaving: () => confirmBox.close(),
        onReconnecting: () => confirmBox.close(),
    },
    // It closes itself without a player.
    choice: { isOpen: () => choiceBox.isOpen, onLeaving: 'stays', onReconnecting: 'stays' },
    skills: {
        isOpen: () => skillMenu.isOpen,
        onLeaving: () => skillMenu.close(),
        onReconnecting: 'stays',
    },
    locker: describeBeside('locker'),
    shop: describeBeside('shop'),
    collection: describeBeside('collection'),
    inventory: {
        isOpen: () => inventory.isOpen,
        onLeaving: () => inventory.toggle(),
        onReconnecting: 'stays',
    },
});
/** Tells the server whether we are in anything that the world waits for. */
function tellIfWaiting() {
    // A terminal that was open before a reload opens before there is anyone to tell. `onConnected` does.
    connection.played?.session.setMenu(panels.blocks('world'));
}
/** For panels that the world waits for, as they open and close. */
const noticeToggle = () => {
    tellIfWaiting();
    input.forget();
};
/** What was clicked in the bag while the world waited is long past. */
const forgetItemActions = () => {
    if (connection.played) connection.played.itemActions.length = 0;
};

guardDoubleClicks();
const input = createInput({
    takesClick: () => targets.takeClick(),
    onSkill: (slot) => playerTick.rememberAim(slot, 'press'),
});

const sound = createGameSound(content, {
    getPan: (position) => (renderer.toScreen(position, 1).x / window.innerWidth) * 2 - 1,
    onVote: (name, opinion) => getPlayed().session.voteOnSound(name, opinion),
});

// Before everything else that listens to keys, so that nothing typed into it reaches them.
const terminal = createTerminal(document.body, content, {
    getAccess: () => connection.played?.session.terminal,
    hasCharacter: () => connection.played?.session.player !== undefined,
    getEditMode: () => editMode,
    getSound: () => sound,
    getDebugViews: () => ({ collision: collisionOverlay, hitbox: hitboxes }),
    getProfiler: () => profilerPanel,
    getHits: () => hitsPanel,
    getChanges: () => changesPanel,
    send(line, onAnswer) {
        const aim = camera.getOffset(renderer.screenToGround(input.pointer()));
        getPlayed().session.command(line, aim, onAnswer);
    },
    isAside: () => panels.blocks('toolKeys') || editMode.isTyping,
    onReport: () => reporting.start(),
    onToggle: noticeToggle,
    onPoint: input.movePointer,
});
const cardTable = createCardTable(document.body, { say, onToggle: noticeToggle });
// After the terminal, whose keys come first, and before everything that can be clicked.
const editMode = createEditMode(document.body, {
    isAside: () => panels.blocks('toolKeys'),
    onReport: () => reporting.start(),
    onToggle(isOn) {
        // It works on what is behind the terminal, as it does without it.
        terminal.setShading(!isOn);
        noticeToggle();
        forgetItemActions();
    },
});
// Before the skills and the choices, whose numbers it takes while it is open.
const voteList = createVoteList(document.body, sound, {
    onToggle() {
        noticeToggle();
        forgetItemActions();
    },
});
// Before the menu and everything else it covers, so that Escape closes it first.
const changesPanel = createChangesPanel(document.body, () => {
    noticeToggle();
    forgetItemActions();
});
// Before the menu and the panels, so that Escape closes explanations before it closes those.
createKeywordStack(document.body, () => content);
const frameRate = createFrameRate();
const healthEdge = createHealthEdge(document.body, content);
const menu = createMenu(document.body, {
    isNeededInHiddenTab: () => !panels.blocks('menuWhenHidden'),
    onToggle(open) {
        tellIfWaiting();
        if (open) return;
        // What was clicked meanwhile was only read.
        input.forget();
        forgetItemActions();
    },
    onLeave() {
        rememberCharacter(undefined);
        connection.leave();
    },
    // Not only the connection, as the server may run another build by now.
    onPlayHere: () => window.location.reload(),
    onSkills: () => openSkills(),
    frameRate,
    healthEdge,
    getSound: () => ({
        getVolume: (part) => sound.getVolume(part),
        setVolume: (part, percent) => sound.setVolume(part, percent),
        playSample: () => sound.playOwn('bladeHit'),
    }),
});
const characterStage = createCharacterStage(content);
const characterScreen = createCharacterScreen(document.body, content, {
    onPlay: (id) => getPlayed().session.play(id),
    onDelete(id) {
        if (getLastCharacter() === id) rememberCharacter(undefined);
        getPlayed().session.deleteCharacter(id);
    },
    onCreate: (character) => getPlayed().session.create(character),
});
const damageNumbers = createDamageNumbers(document.body, (ground, height) =>
    renderer.toScreen(ground, height),
);
const labels = createLabels(document.body);
const countFps = createFpsCounter(document.body);
const profilerPanel = createProfilerPanel(document.body);
const hitsPanel = createHitsPanel(document.body, content, {
    tuning,
    getHandling: () => connection.played?.session.world?.handling,
    run: terminal.run,
    say: (text) => say(text),
});
const hitboxes = createHitboxOverlay(document.body, params.has('hitboxes'));
const collisionOverlay = createCollisionOverlay(document.body);
const hud = createHud(document.body, content);
const choiceBox = createChoiceBox(document.body, (act) => {
    const played = getPlayed();
    const { player } = played.session;
    if (act.type === 'use') played.chosen = act.chosen;
    else if (act.screen === 'shop') inventory.openBeside({ opens: 'shop', shop: act.shop });
    else if (player) screens[act.screen](player);
});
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
const skillMenu = createSkillMenu(document.body, content, noticeToggle);
// Before the inventory, which it covers and closes before.
const confirmBox = createConfirmBox(document.body);
const inventory = createInventoryPanel(document.body, content, (wanted) => items.act(wanted));
// After the inventory, whose place on the left it takes.
const collectionPanel = createCollectionPanel(document.body, content, () => {
    if (getPlayed().session.player?.inventory?.held) say('Put it in your bag first');
});
/** Opens the skills in place of the inventory, as there is no room for both. */
function openSkills() {
    if (inventory.isOpen) inventory.toggle();
    if (!skillMenu.isOpen) skillMenu.toggle();
}
const items = createItemHandling({
    ...{ content, inventory, confirmBox, sound, say, getPlayed },
    getPointer: () => input.pointer(),
    toGround: (screen) => renderer.screenToGround(screen),
});
const groundTooltip = createItemTooltip(document.body, content, GROUND_TOOLTIP);
const dropLabels = createDropLabels(
    document.body,
    (id) => {
        // There they are only read about.
        if (panels.blocks('drops')) return;
        // Going there is what the player wants now, rather than what they pressed before.
        input.forget();
        // Clicked with the inventory open, it goes in the hand, to be put where it belongs. F is for
        // gathering quickly, into the bag.
        items.pickUp(id, inventory.isOpen);
    },
    groundTooltip,
);
const dropNames = createDropNames({ content, renderer, camera, dropLabels, say });
const reportBox = createReportBox(document.body, noticeToggle);

let lastDraw = -Infinity;
const reporting = createReporting({
    ...{ content, renderer, reportBox, editMode, panels, say, getPlayed },
    areHitboxesShown: () => hitboxes.isOn,
    describeClient: () => ({
        ...diagnostics.describe(),
        url: window.location.href,
        errors: getPageErrors(),
    }),
    redraw: () => (lastDraw = -Infinity),
});
const talk = createEntityTalk({ content, renderer, choiceBox, inventory, getPlayed });
const targets = createPointerTargets({
    ...{ content, renderer, input, panels, talk, getPlayed },
    isWorldDimmed: () => terminal.isShading,
    keepPointedAt: (id, now) => editMode.keepPointedAt(id, now),
});
const playerTick = createPlayerTick({
    ...{ content, renderer, input, camera, panels, talk, items },
    ...{ inventory, skillMenu, vesselBar, say, getPlayed },
});
const pageStyle = getComputedStyle(document.documentElement);
const aimCursor = createAimCursor(
    document.querySelector<HTMLElement>('body > canvas') ?? document.body,
    {
        usual: pageStyle.getPropertyValue('--cursor'),
        opponent: pageStyle.getPropertyValue('--cursor-opponent'),
    },
);
const drawPicture = createWorldPicture({
    ...{ content, renderer, camera, sound, targets, dropLabels },
    ...{ hitboxes, collisionOverlay, aimCursor },
});
const showInterface = createWorldInterface({
    ...{ content, renderer, camera, input, panels, dropNames, damageNumbers, labels },
    ...{ choiceBox, inventory, collectionPanel, confirmBox, characterSheet, skillMenu },
    ...{ vesselBar, targetFrame, friendBars, hud },
});
const advance = createFixedStep(() => playerTick.act());

connection.connect();
// A hidden tab draws no frames, and its friends would miss it until someone looks at it.
setInterval(() => goBack(getPlayed()), 1000);

// The wheel looks closer. The inventory turns what is held with it.
window.addEventListener(
    'wheel',
    ({ target, deltaY, ctrlKey }) => {
        if (ctrlKey || isPanelLike(target) || panels.blocks('zoom')) return;
        // Mice send large steps, and trackpads many small ones.
        renderer.zoom?.(Math.max(-0.2, Math.min(0.2, -deltaY / 500)));
    },
    { passive: true },
);
const getActivity = createPlayerActivity(panels);

/** Why nothing is saved, as last shown. The server says so again after connecting, so it is news only if it changed. */
let shownSaveProblem: string | undefined;
let lastTime = performance.now();
/** Where the pointer was in the last picture. */
let readAt: Vec2 = { x: 0, y: 0 };

function frame(time: number) {
    // First, so that an error in one frame doesn't stop the game, which could then not be reported.
    requestAnimationFrame(frame);
    if (!frameRate.isDue(time)) return;
    profiler.frame(() => runFrame(time));
}

function runFrame(time: number) {
    const played = getPlayed();
    const { session } = played;
    const { paused, player } = session;
    countFps(time);
    if (session.window !== undefined) rememberWindow(session.window);
    goBack(played);
    const wantsReport = input.report();
    // What was pressed while choosing a character, or without a connection, isn't meant for the game.
    if (!player || !played.wasPlaying) input.forget();
    followCharacter(played, () => characterScreen.clear(session.character));
    if (session.terminal) editMode.allow(session.terminal.game);
    const gap = Math.max(0, time - lastTime) / 1000;
    // Don't make up for a stall. The server would have to work through all those late inputs.
    const elapsed = paused || gap > STALL_SECONDS ? 0 : gap * session.speed;
    lastTime = time;
    if (!paused) meter.record('frameMs', gap * 1000);
    useKeys(player);
    reporting.update(wantsReport);
    // The world waits meanwhile, but what is arranged there shows at once.
    if (paused && skillMenu.isOpen) {
        const skillChoice = skillMenu.takeChoice();
        if (skillChoice && player)
            session.tick({ move: { x: 0, y: 0 }, aim: { ...player.position }, skillChoice });
    }
    const amount = profiler.time('game', () => advance(elapsed));
    showMenus(played, player, time);
    talk.update(!panels.blocks('talk'));

    const pointer = input.pointer();
    // Whoever is pointed at can be read about while paused.
    const isPointerMoving = pointer.x !== readAt.x || pointer.y !== readAt.y;
    const isStill = paused && !panels.drawWhilePaused(isPointerMoving);
    if (player && (!isStill || time - lastDraw >= PAUSED_REDRAW_MS)) {
        lastDraw = time;
        readAt = { ...pointer };
        drawWorld(played, player, { time, gap, elapsed, amount });
        document.body.dataset.ready = 'true';
    }
    if (player)
        played.measureAttention(gap, {
            activity: getActivity(player, played.isInFight),
            read: (groundTooltip.about ?? inventory.readAbout)?.id,
            seen: played.seenItems,
        });
}

/** Opens and closes panels by their keys. */
function useKeys(player: Actor | undefined) {
    const areForPanels = !panels.blocks('keys');
    if (input.inventory() && player && areForPanels) {
        skillMenu.close();
        inventory.toggle();
    }
    if (input.skills() && player && areForPanels) {
        if (skillMenu.isOpen) skillMenu.close();
        else openSkills();
    }
    // The same key names the affixes in tooltips.
    document.body.toggleAttribute('data-naming', input.isHeld(PEEK_ITEM_NAMES.codes));
    if (input.itemNames() && areForPanels) dropNames.toggle();
}

/** Shows what there is without a world as well: the menu, the characters and the skills. */
function showMenus(played: PlayedWorld, player: Actor | undefined, time: number) {
    const { session } = played;
    const { rift } = session.world;
    const isFarAway = rift !== null && !!player && isInside(rift.dungeon, player.position);
    // Alone, nobody has to be asked, so it says so before the server does.
    const isAlone = session.world.actors.every(
        (actor) => actor.id === player?.id || !isPlayer(content, actor),
    );
    const isPaused = session.paused || (panels.blocks('worldAtOnce') && isAlone);
    // Nothing in the world makes a sound while it is paused, but the player may ask for one, such as to vote on it.
    const isPlaceQuiet = isPaused && !menu.isAtSettings;
    sound.setAside(!player || panels.blocks('sound') ? 'all' : isPlaceQuiet ? 'place' : 'nothing');
    profiler.begin('panels');
    const choice = getOpenChoice(played);
    menu.show({
        connected: player !== undefined && !session.isWaiting && !session.isReplaced,
        isReplaced: session.isReplaced,
        paused: isPaused,
        isChoosing: choice !== undefined,
        canLeave: session.character !== undefined && !isFarAway,
        saveProblem: session.saveProblem,
    });
    characterScreen.show(choice, session.saveProblem);
    characterScreen.paint(time);
    skillMenu.paint(time);
    changesPanel.paint(time);
    profiler.end();
    const { figure } = characterScreen;
    if (!player && figure)
        renderer.render(characterStage.view(figure, characterScreen.turn, time / 1000));
    if (player && session.saveProblem !== shownSaveProblem) {
        shownSaveProblem = session.saveProblem;
        hud.say(shownSaveProblem ?? 'The game is saved again', SAVE_PROBLEM_SECONDS);
    }
}

/** Draws and sounds the world and all that is about it. */
function drawWorld(
    played: PlayedWorld,
    player: Actor,
    now: { time: number; gap: number; elapsed: number; amount: number },
) {
    const { session, viewBuilder } = played;
    const { time, gap, elapsed, amount } = now;
    const frame = profiler.time('game', () => session.frame(elapsed, amount));
    // Whatever is seen or heard of a hit goes by this, so that all of it comes as the blade gets there.
    const shown = profiler.time('view', () =>
        played.hitMoments.follow(frame, player.id, (...asked) => renderer.getSweep?.(...asked)),
    );
    played.shownActors = shown.actors;
    profiler.time('view', () =>
        viewBuilder.record(shown.events, shown.time, player.id, shown.arrived),
    );
    const isFighting = played.fight.update(player, shown.actors, shown.events, shown.time);
    played.isInFight = isFighting;
    hitsPanel.update();
    healthEdge.show(player, elapsed);
    tellNews(content, played, player, shown, { hud, inventory, levelBanner, collectionPanel });
    const drawStart = performance.now();
    const drawn = drawPicture(played, player, { shown, isFighting, time, seconds: gap });
    showInterface(played, player, {
        ...{ ...drawn, shown, isFighting, time },
        skillBarSeconds: panels.keeps('skillBar') ? Math.min(gap, STALL_SECONDS) : elapsed,
    });
    meter.record('drawMs', performance.now() - drawStart);
}
requestAnimationFrame(frame);
