import type { Activity } from '../net/attention.ts';
import type { Screen } from '../sim/entities.ts';

/** What can be open beside the bag. */
type BesideName = Exclude<Screen['opens'], 'cards'>;

/** Everything that can be open over the game and has a say in what still goes on. */
export type PanelName =
    | 'cards'
    | 'menu'
    | 'terminal'
    | 'edits'
    | 'report'
    | 'votes'
    | 'changes'
    | 'confirm'
    | 'choice'
    | 'skills'
    | BesideName
    | 'inventory';

/** What a panel keeps from the game while it is open. */
interface Blocks {
    /** Time in the world, once everyone has something open that blocks it. */
    world: boolean;
    /** The same as far as we can tell alone, before the server says that the world waits. */
    worldAtOnce: boolean;
    /** Our player: they stand still, and stop walking to what was clicked. */
    moves: boolean;
    /** What was done with items, which is forgotten instead. */
    itemActions: boolean;
    /** Turning to the pointer. Whoever stands and reads keeps facing the same way. */
    facing: boolean;
    /** Clicks on people, things and mounts. */
    clicks: boolean;
    /** Pointing at people and things that can be clicked. */
    people: boolean;
    /** Pointing at allies to ride on. */
    mounts: boolean;
    /** Pointing at opponents. */
    opponents: boolean;
    /** What skills go by: pointing at allies to heal, and locking on. */
    targeting: boolean;
    /** Clicks on the names of items on the ground. */
    drops: boolean;
    /** The wheel, which looks closer. */
    zoom: boolean;
    /** Keys that open panels and name items, and that light up in the skill bar. */
    keys: boolean;
    /** Talking to someone, which ends. */
    talk: boolean;
    /** Every sound of the game. */
    sound: boolean;
    /** Typing into the terminal and edit mode, as it is typed into itself. */
    toolKeys: boolean;
    /** The menu, which otherwise opens in a hidden tab. */
    menuWhenHidden: boolean;
    /** Room for the character sheet, next to the bag. */
    characterSheet: boolean;
}

/** What a panel keeps going that would end or wait otherwise. */
interface Keeps {
    /** Whoever was pointed at last, to go to what it says about them and read it. */
    target: boolean;
    /** The skill bar, while the world waits. */
    skillBar: boolean;
}

interface PanelRules {
    blocks: Readonly<Blocks>;
    keeps: Readonly<Keeps>;
    /** Whether the picture of the world is drawn anew while the world waits. It is frozen otherwise. */
    drawsWhilePaused: 'always' | 'asThePointerMoves' | 'never';
    /** What the player is busy with, for their analytics. Undefined if whatever is under it says so. */
    activity: Activity | undefined;
}

const NOTHING_KEPT: Keeps = { target: false, skillBar: false };

const BAG: PanelRules = {
    blocks: {
        world: false,
        worldAtOnce: false,
        moves: false,
        itemActions: false,
        facing: true,
        clicks: false,
        people: false,
        mounts: true,
        opponents: true,
        targeting: true,
        drops: false,
        zoom: true,
        keys: false,
        talk: false,
        sound: false,
        toolKeys: false,
        menuWhenHidden: false,
        characterSheet: false,
    },
    keeps: NOTHING_KEPT,
    drawsWhilePaused: 'never',
    activity: 'inventory',
};
/** Only ever open together with the bag, which says the rest. */
const describeBeside = (activity: BesideName): PanelRules => ({
    ...BAG,
    blocks: { ...BAG.blocks, characterSheet: true },
    activity,
});

/**
 * Everything that systems need to know of panels. A new panel answers every question here, and a new question is
 * answered for every panel. Of several that are open, the first says what the player is busy with.
 */
const PANEL_RULES: Readonly<Record<PanelName, PanelRules>> = {
    cards: {
        blocks: {
            world: true,
            worldAtOnce: false,
            moves: true,
            itemActions: true,
            facing: true,
            clicks: true,
            people: true,
            mounts: true,
            opponents: false,
            targeting: false,
            drops: false,
            zoom: false,
            keys: false,
            talk: false,
            sound: true,
            toolKeys: false,
            // There, the player stands still already, and the cards go on by themselves.
            menuWhenHidden: true,
            characterSheet: false,
        },
        keeps: NOTHING_KEPT,
        drawsWhilePaused: 'never',
        activity: 'cards',
    },
    menu: {
        blocks: {
            world: true,
            worldAtOnce: true,
            moves: true,
            itemActions: true,
            facing: true,
            clicks: true,
            people: true,
            mounts: true,
            opponents: false,
            targeting: true,
            drops: true,
            zoom: true,
            keys: true,
            talk: true,
            sound: false,
            toolKeys: false,
            menuWhenHidden: false,
            characterSheet: false,
        },
        keeps: { target: true, skillBar: false },
        drawsWhilePaused: 'asThePointerMoves',
        activity: 'menu',
    },
    terminal: {
        blocks: {
            world: true,
            worldAtOnce: false,
            moves: true,
            itemActions: false,
            facing: true,
            clicks: true,
            people: true,
            mounts: true,
            opponents: false,
            targeting: true,
            drops: false,
            zoom: true,
            keys: false,
            talk: false,
            sound: false,
            toolKeys: false,
            menuWhenHidden: false,
            characterSheet: false,
        },
        // What is done in it shows right away, such as another light.
        keeps: { target: false, skillBar: true },
        drawsWhilePaused: 'always',
        activity: 'menu',
    },
    edits: {
        blocks: {
            world: true,
            worldAtOnce: false,
            moves: true,
            itemActions: false,
            facing: true,
            clicks: true,
            people: true,
            mounts: true,
            opponents: false,
            targeting: false,
            drops: false,
            zoom: false,
            keys: false,
            talk: false,
            sound: false,
            toolKeys: false,
            menuWhenHidden: false,
            characterSheet: false,
        },
        keeps: NOTHING_KEPT,
        // For the tooltips that are to be edited.
        drawsWhilePaused: 'always',
        activity: 'menu',
    },
    report: {
        blocks: {
            world: true,
            worldAtOnce: false,
            moves: true,
            itemActions: true,
            facing: true,
            clicks: true,
            // It still shows who is pointed at.
            people: false,
            mounts: false,
            opponents: false,
            targeting: false,
            drops: false,
            zoom: false,
            keys: false,
            talk: false,
            sound: false,
            toolKeys: true,
            menuWhenHidden: false,
            characterSheet: false,
        },
        keeps: NOTHING_KEPT,
        drawsWhilePaused: 'never',
        activity: 'menu',
    },
    votes: {
        blocks: {
            world: true,
            worldAtOnce: false,
            moves: true,
            itemActions: true,
            facing: true,
            clicks: true,
            people: true,
            mounts: true,
            opponents: false,
            targeting: false,
            drops: false,
            zoom: false,
            keys: false,
            talk: false,
            sound: false,
            toolKeys: false,
            menuWhenHidden: false,
            characterSheet: false,
        },
        keeps: NOTHING_KEPT,
        drawsWhilePaused: 'never',
        activity: 'menu',
    },
    // It covers everything, and is only read.
    changes: {
        blocks: {
            world: true,
            worldAtOnce: false,
            moves: true,
            itemActions: true,
            facing: true,
            clicks: true,
            people: true,
            mounts: true,
            opponents: true,
            targeting: true,
            drops: true,
            zoom: true,
            keys: true,
            talk: false,
            sound: false,
            toolKeys: false,
            menuWhenHidden: true,
            characterSheet: false,
        },
        keeps: NOTHING_KEPT,
        drawsWhilePaused: 'never',
        activity: 'menu',
    },
    // It covers the page and takes its own keys, so nothing has to ask about it.
    confirm: {
        blocks: {
            world: false,
            worldAtOnce: false,
            moves: false,
            itemActions: false,
            facing: false,
            clicks: false,
            people: false,
            mounts: false,
            opponents: false,
            targeting: false,
            drops: false,
            zoom: false,
            keys: false,
            talk: false,
            sound: false,
            toolKeys: false,
            menuWhenHidden: false,
            characterSheet: false,
        },
        keeps: NOTHING_KEPT,
        drawsWhilePaused: 'never',
        activity: undefined,
    },
    choice: {
        blocks: {
            world: false,
            worldAtOnce: false,
            moves: false,
            itemActions: false,
            facing: true,
            clicks: false,
            people: false,
            mounts: false,
            opponents: false,
            targeting: false,
            drops: false,
            zoom: false,
            keys: false,
            talk: false,
            sound: false,
            toolKeys: false,
            menuWhenHidden: false,
            characterSheet: true,
        },
        keeps: NOTHING_KEPT,
        drawsWhilePaused: 'never',
        activity: 'talk',
    },
    skills: {
        blocks: {
            world: true,
            worldAtOnce: false,
            moves: false,
            itemActions: false,
            facing: true,
            clicks: false,
            people: false,
            mounts: false,
            opponents: true,
            targeting: true,
            drops: false,
            zoom: false,
            keys: false,
            talk: false,
            sound: false,
            toolKeys: false,
            menuWhenHidden: false,
            characterSheet: false,
        },
        keeps: NOTHING_KEPT,
        // What is arranged there shows at once.
        drawsWhilePaused: 'always',
        activity: 'skills',
    },
    locker: describeBeside('locker'),
    shop: describeBeside('shop'),
    collection: describeBeside('collection'),
    inventory: BAG,
};
const PANEL_NAMES = Object.keys(PANEL_RULES) as PanelName[];

/** A panel as it is now, and what becomes of it once the world behind it goes away. */
export interface Panel {
    isOpen: () => boolean;
    /** Closes it as the player leaves for the characters. */
    onLeaving: (() => void) | 'stays';
    /** Closes it before connecting again by itself. */
    onReconnecting: (() => void) | 'stays';
}

export interface OpenPanels {
    /** Whether anything that is open keeps this from the game. */
    blocks(what: keyof Blocks): boolean;
    /** Whether anything that is open keeps this going. */
    keeps(what: keyof Keeps): boolean;
    /** Whether to draw the world anew while it waits. */
    drawWhilePaused(isPointerMoving: boolean): boolean;
    /** What the player is busy with, if anything is open. */
    readonly activity: Activity | undefined;
    /** Which are open, for a report. */
    describe(): Record<PanelName, boolean>;
    /** Closes those that don't outlast this. */
    close(on: 'onLeaving' | 'onReconnecting'): void;
}

/** Answers what the open panels mean for the rest of the game, so that nothing else has to list them. */
export function createOpenPanels(panels: Readonly<Record<PanelName, Panel>>): OpenPanels {
    const isAnyOpen = (isMeant: (rules: PanelRules) => boolean) =>
        PANEL_NAMES.some((name) => isMeant(PANEL_RULES[name]) && panels[name].isOpen());
    return {
        blocks: (what) => isAnyOpen(({ blocks }) => blocks[what]),
        keeps: (what) => isAnyOpen(({ keeps }) => keeps[what]),
        drawWhilePaused: (isPointerMoving) =>
            isAnyOpen(
                ({ drawsWhilePaused }) =>
                    drawsWhilePaused === 'always' ||
                    (drawsWhilePaused === 'asThePointerMoves' && isPointerMoving),
            ),
        get activity() {
            const name = PANEL_NAMES.find(
                (one) => PANEL_RULES[one].activity !== undefined && panels[one].isOpen(),
            );
            return name && PANEL_RULES[name].activity;
        },
        describe: () =>
            Object.fromEntries(PANEL_NAMES.map((name) => [name, panels[name].isOpen()])) as Record<
                PanelName,
                boolean
            >,
        close(on) {
            for (const name of PANEL_NAMES) {
                const { isOpen, [on]: close } = panels[name];
                if (close !== 'stays' && isOpen()) close();
            }
        },
    };
}
