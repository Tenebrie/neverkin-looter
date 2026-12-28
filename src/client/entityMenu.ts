import type {
    AnyEntityDef,
    EntityControls,
    EntityDifficulty,
    EntityTier,
    Offer,
    Screen,
    SmallTalk,
    Talk,
    Weekday,
} from '../sim/entities.ts';
import { getTalk } from '../sim/entities.ts';
import type { LevelRange, Progress } from '../sim/collection.ts';
import type { Rift } from '../sim/rift.ts';

/** What picking an entry does. The menu stays open for an answer. */
export type MenuAct =
    | { type: 'use'; chosen: { choice: number; difficulty?: string } }
    | { type: 'open'; screen: Exclude<Screen['opens'], 'shop'> }
    | { type: 'open'; screen: 'shop'; shop: string }
    | { type: 'answer'; text: string }
    | { type: 'leave' };

export interface MenuEntry {
    label: string;
    act: MenuAct;
}

/** Some of the levels that the player picks one of. */
export interface MenuTier {
    label: string;
    /** How much of what it is for the player has collected. */
    progress: Progress;
    levels: readonly MenuLevel[];
    /** What opens the first of them, unless that is open. */
    opensBy?: string;
}

export type MenuLevel = EntityTier['levels'][number];

/** What someone says, and what one can answer. */
export interface TalkMenu {
    speaker: { name: string; says: string };
    /** What is only for fun, above the entries and without numbers, which so stay the same. */
    smallTalk: readonly MenuEntry[];
    /** The first of them is what pressing the interaction key twice takes. */
    entries: readonly MenuEntry[];
}

/** What there is to do with a thing, which is one button. */
export type MenuControls =
    | {
          asks: 'level';
          difficulties: readonly EntityDifficulty[];
          tiers: readonly MenuTier[];
          /** The `value` of the level that is chosen to begin with. */
          start: number;
      }
    | Extract<EntityControls, { asks: 'once' }>;

/** What an entity asks of whoever uses it: people talk, and a thing has controls, and maybe someone who minds it. */
export type EntityMenu =
    | { type: 'talk'; talk: TalkMenu }
    | { type: 'controls'; controls: MenuControls; minder?: TalkMenu };

function toAct(offer: Offer | SmallTalk, today: Weekday): MenuAct {
    if (!('opens' in offer)) {
        const { answers } = offer;
        return { type: 'answer', text: typeof answers === 'string' ? answers : answers[today] };
    }
    return offer.opens === 'shop'
        ? { type: 'open', screen: 'shop', shop: offer.shop }
        : { type: 'open', screen: offer.opens };
}

function getTalkMenu(
    talk: Talk,
    { isDressedUp = false, today }: Pick<MenuContext, 'isDressedUp' | 'today'>,
): TalkMenu {
    const { name, greeting, smallTalk = [], offers, showsOff } = talk;
    const toEntry = (said: Offer | SmallTalk) => ({
        label: said.label,
        act: toAct(said, today),
    });
    return {
        speaker: { name, says: (isDressedUp ? showsOff : undefined) ?? greeting },
        smallTalk: smallTalk.map(toEntry),
        entries: [...offers.map(toEntry), { label: 'Goodbye', act: { type: 'leave' } }],
    };
}

function getMenuControls(
    controls: EntityControls,
    getProgress: (rifts: LevelRange) => Progress,
): MenuControls {
    if (controls.asks === 'once') return controls;
    const isOpen = ({ isOpen }: MenuLevel) => isOpen;
    const tiers = controls.tiers.map(({ label, collects, levels, opensBy }) => ({
        ...{ label, progress: getProgress(collects), levels },
        ...(!levels.some(isOpen) && { opensBy }),
    }));
    const start = tiers.flatMap(({ levels }) => levels).findLast(isOpen)?.value ?? 0;
    return { asks: 'level', difficulties: controls.difficulties ?? [], tiers, start };
}

/** What the player hears of the world and of themselves in a menu. */
export interface MenuContext {
    rift: Rift | null;
    openRiftLevel: number;
    /** Whoever minds it, see `EntityDef.mindedBy`. */
    minder?: AnyEntityDef | undefined;
    /** Whether whoever talks has something on that our player sold them, see `getClothesSold`. */
    isDressedUp?: boolean;
    /** Where the player is. */
    today: Weekday;
    /** How much our player has of what counts for these rifts. */
    getProgress: (rifts: LevelRange) => Progress;
}

/** What to ask before this is used now. Undefined if using it needs no question. */
export function getEntityMenu(def: AnyEntityDef, context: MenuContext): EntityMenu | undefined {
    const { rift, openRiftLevel, minder, getProgress } = context;
    const talk = getTalk(def);
    if (talk) return { type: 'talk', talk: getTalkMenu(talk, context) };
    if (!def.controls) return undefined;
    const controls = getMenuControls(def.controls(rift, openRiftLevel), getProgress);
    const talker = minder && getTalk(minder);
    return {
        type: 'controls',
        controls,
        ...(talker && { minder: getTalkMenu(talker, context) }),
    };
}

/** What can be picked at its controls. Once that is something else, the menu asks another question. */
export const listValues = (menu: EntityMenu): number[] =>
    menu.type === 'talk'
        ? []
        : menu.controls.asks === 'once'
          ? [menu.controls.value]
          : menu.controls.tiers.flatMap(({ levels }) => levels.map(({ value }) => value));
