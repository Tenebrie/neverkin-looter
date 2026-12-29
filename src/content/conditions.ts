import { joinSentences, type BuffDef } from '../sim/api.ts';
import { SAP_THEME } from './treeSap.ts';

// What anyone can end up in, whichever skill, item or monster caused it. Each is a keyword, explained
// by its own words here, so those fit any cause. Statuses that damage types build up are in
// `ailments.ts`.

const HELD_THEME = { hot: 0xf0ffc0, main: 0x7ed957, deep: 0x1f5a24 };
const STUN_THEME = { hot: 0xfff6d0, main: 0xffc23a, deep: 0x7a4a08 };
/** Pale and warm, as too much light is. */
const GLARE_THEME = { hot: 0xfffdf2, main: 0xffe3a0, deep: 0x6a5220 };
const AIR_THEME = { hot: 0xfff4dc, main: 0xd9a566, deep: 0x5a3818 };

/** Its explanation ends with how long it lasts, so texts that give it don't say that. */
const defineCondition = (
    def: BuffDef & { name: string; description: string; icon: string },
): BuffDef => ({
    ...def,
    condition: true,
    description: joinSentences(
        def.description,
        def.seconds === undefined ? undefined : `Lasts ${def.seconds} s`,
    ),
});

/** The share of the giver's spell power that it takes every second, and what everyone who hits gets. */
const WITHERING = { share: 0.18, healing: 2 };

/** What some leave of their speed. */
const SPEED = { slowed: 0.45, pinned: 0.15 };
const slower = (factor: number) => `${Math.round((1 - factor) * 100)}% slower`;

/** How often those who are blinded miss. */
const BLIND = 0.25;

/** How many spears fit into someone, and what each leaves of their speed. */
const MOST_SPEARS = 5;
const SPEAR_DRAG = 0.93;

/** The part of a hit that goes on to whoever they are Stitched to. */
export const STITCH_SHARE = 0.3;

const AIRBORNE_ICON =
    'M4 9.5 L12 1.5 L20 9.5 L20 13 L12 5 L4 13 Z M4 16.5 L12 8.5 L20 16.5 L20 20 L12 12 L4 20 Z M7 21.5 L17 21.5 L17 23 L7 23 Z';
const STUNNED_ICON =
    'M12 9 A7 7 0 1 0 12.01 9 Z M9 14.2 L10.2 13 L11.4 14.2 L12.4 13.2 L11.2 12 L12.4 10.8 L11.4 9.8 Z M4 1.5 L5 4 L7.5 5 L5 6 L4 8.5 L3 6 L0.5 5 L3 4 Z M12 0.5 L13 3 L15.5 4 L13 5 L12 7.5 L11 5 L8.5 4 L11 3 Z M20 1.5 L21 4 L23.5 5 L21 6 L20 8.5 L19 6 L16.5 5 L19 4 Z';

/** How long a buildup stays after the last attempt, in seconds. */
const BUILD_UP_SECONDS = 8;
/** What it loses every second after that. Slowly, as what fills it often has long cooldowns. */
const BUILD_UP_DRAINS = 5;

/** What fills up until someone loses control, see `BuffDef.builtUpBy`. */
const defineBuildUp = (
    name: string,
    to: string,
    look: Pick<BuffDef, 'icon' | 'theme' | 'vfx'>,
): BuffDef => ({
    name: `${name} Buildup`,
    description: `When full, they are ${to}. [[Composure]] slows it, and wears down. It drains after ${BUILD_UP_SECONDS} s.`,
    ...look,
    vfx: { meter: true, ...look.vfx },
    tile: 'meter',
    seconds: BUILD_UP_SECONDS,
    drains: BUILD_UP_DRAINS,
    maxStacks: 100,
});

export const controlBuildUps = {
    airborneBuildUp: defineBuildUp('Airborne', 'Airborne', {
        icon: AIRBORNE_ICON,
        theme: AIR_THEME,
        vfx: { jolts: true },
    }),
    stunnedBuildUp: defineBuildUp('Stun', 'Stunned', { icon: STUNNED_ICON, theme: STUN_THEME }),
} satisfies Record<string, BuffDef>;

export const conditions = {
    slowed: defineCondition({
        name: 'Slowed',
        icon: 'M5 1.5 L19 1.5 L19 4 L17.6 4 C17.6 8 15.5 10.2 13.4 12 C15.5 13.8 17.6 16 17.6 20 L19 20 L19 22.5 L5 22.5 L5 20 L6.4 20 C6.4 16 8.5 13.8 10.6 12 C8.5 10.2 6.4 8 6.4 4 L5 4 Z',
        description: `Moves ${slower(SPEED.slowed)}`,
        theme: { hot: 0xf4f8ff, main: 0x8fb4ff, deep: 0x2a3a90 },
        vfx: { mark: 'moons' },
        seconds: 3,
        moveFactor: SPEED.slowed,
    }),
    withered: defineCondition({
        name: 'Withered',
        icon: 'M8.6 23 L8.6 10 C8.6 2.5 19.5 2 19.5 9 L17.2 9 C17.2 4.8 10.9 5 10.9 10 L10.9 23 Z M13.6 9.6 L23 9.6 L22.3 15 L20.6 13.4 L18.4 16.8 L16.2 13.4 L14.4 15 Z M8 19.5 C4.5 19.8 1.6 17.6 1 14 C4.6 13.8 7.4 15.8 8 17.5 Z M19.5 19 L21 20.5 L19.5 22 L18 20.5 Z',
        description:
            `Loses health every second, [[${WITHERING.share * 100}%|Spell Power]] of whoever caused it. ` +
            `Restores ${WITHERING.healing} health to anyone who hits them.`,
        theme: { hot: 0xe6ffb0, main: 0x7fd83a, deep: 0x1f4a12 },
        vfx: { mark: 'wisps' },
        seconds: 5,
        wearBy: { power: 'spell', share: WITHERING.share },
        react: {
            hitTaken(ctx, { by }) {
                if (by) ctx.heal(by, WITHERING.healing);
            },
        },
    }),
    airborne: defineCondition({
        name: 'Airborne',
        icon: AIRBORNE_ICON,
        description: 'In the air, and helpless until they land',
        theme: AIR_THEME,
        vfx: { lifts: true },
        seconds: 1.5,
        stuns: true,
        builtUpBy: 'airborneBuildUp',
    }),
    stunned: defineCondition({
        name: 'Stunned',
        icon: STUNNED_ICON,
        description: 'Sees stars, and can do nothing',
        theme: STUN_THEME,
        vfx: { mark: 'stars' },
        seconds: 1.8,
        stuns: true,
        builtUpBy: 'stunnedBuildUp',
    }),
    pinned: defineCondition({
        name: 'Pinned',
        icon: 'M0.81 2.41 L8.43 12.4 L7.71 12.94 L8.2 13.58 L9.15 13.35 L9.26 16.79 L15.2 18.8 L14.83 12.54 L11.54 11.53 L12.01 10.67 L11.53 10.03 L10.81 10.58 L3.19 0.59 Z M3 19 L23 19 L23 22 L3 22 Z',
        description: `Held to one spot and ${slower(SPEED.pinned)}. Moving away from it breaks free.`,
        theme: SAP_THEME,
        vfx: { mark: 'pin' },
        seconds: 5,
        moveFactor: SPEED.pinned,
        tether: 2.5,
        holds: true,
    }),
    impaled: defineCondition({
        name: 'Impaled',
        icon: 'M12 9 A7 7 0 1 0 12.01 9 Z M11.2 0.5 L12.8 0.5 L12.8 13 L14.4 13 L12 17.5 L9.6 13 L11.2 13 Z M2.2 2.6 L3.4 1.6 L9 9 L7.8 10 Z M21.8 2.6 L20.6 1.6 L15 9 L16.2 10 Z',
        description: `Has ethereal spears stuck in them, up to ${MOST_SPEARS}. Each slows them by ${Math.round((1 - SPEAR_DRAG) * 100)}%. Hooves drive them deeper, or kick them out.`,
        theme: SAP_THEME,
        vfx: { mark: 'spears', full: MOST_SPEARS },
        seconds: 8,
        maxStacks: MOST_SPEARS,
        moveFactor: SPEAR_DRAG,
    }),
    /** For as long as a ribbon ties them, see `ribbons.ts`. */
    stitched: defineCondition({
        name: 'Stitched',
        icon: 'M2 6.5 A4 4 0 1 0 10 6.5 A4 4 0 1 0 2 6.5 Z M14 17.5 A4 4 0 1 0 22 17.5 A4 4 0 1 0 14 17.5 Z M9.5 9.5 L11 8 L12.8 9.8 L11.3 11.3 Z M12 12.4 L13.5 10.9 L15.2 12.7 L13.7 14.2 Z M13 3 L21 3 L21 5 L13 5 Z M3 19 L11 19 L11 21 L3 21 Z',
        description: `Tied to another enemy. ${STITCH_SHARE * 100}% of every hit on one also hurts the other, and when one is thrown or pulled, so is the other. Heavy enemies stay where they are.`,
        theme: { hot: 0xffffff, main: 0xc4ccff, deep: 0x3a3f86 },
    }),
    blinded: defineCondition({
        name: 'Blinded',
        icon: 'M12 5.5 C6.5 5.5 3 9.3 1.5 12 C3 14.7 6.5 18.5 12 18.5 C17.5 18.5 21 14.7 22.5 12 C21 9.3 17.5 5.5 12 5.5 Z M12 8 A4 4 0 1 0 12.01 8 Z M3.5 2 L5 1 L20.5 22 L19 23 Z',
        description: `Each hit of their attacks has a ${Math.round(BLIND * 100)}% chance to miss, and half of that if they are heavy.`,
        theme: GLARE_THEME,
        vfx: { mark: 'glare' },
        seconds: 1,
        misses: BLIND,
    }),
    immobilized: defineCondition({
        name: 'Immobilized',
        icon: 'M10.5 0.5 L10.5 9.3 L9.6 9.3 L9.6 10.1 L10.5 10.5 L8.4 13.3 L12 18.5 L15.6 13.3 L13.5 10.5 L14.4 10.1 L14.4 9.3 L13.5 9.3 L13.5 0.5 Z M1 19.5 L23 19.5 L23 22.5 L1 22.5 Z M2.5 16.3 L7.5 16.6 L7 18.3 Z M21.5 16.3 L16.5 16.6 L17 18.3 Z M4.5 12 L8.6 15.4 L7.5 16.3 Z M19.5 12 L15.4 15.4 L16.5 16.3 Z',
        description: 'Can’t move at all, but can still attack',
        theme: HELD_THEME,
        vfx: { mark: 'pin' },
        seconds: 3,
        moveFactor: 0,
        holds: true,
    }),
} satisfies Record<string, BuffDef>;
