import type { BuffDef } from '../sim/api.ts';

// What anyone can end up in, whichever skill, item or monster caused it. Each is a keyword, explained
// by its own words here, so those fit any cause. Statuses that damage types build up are in
// `ailments.ts`.

const HELD_THEME = { hot: 0xf0ffc0, main: 0x7ed957, deep: 0x1f5a24 };
const AIR_THEME = { hot: 0xfff4dc, main: 0xd9a566, deep: 0x5a3818 };

/** Its explanation ends with how long it lasts, so texts that give it don't say that. */
const defineCondition = (
    def: BuffDef & { name: string; description: string; icon: string },
): BuffDef => ({
    ...def,
    description:
        def.seconds === undefined ? def.description : `${def.description} Lasts ${def.seconds} s.`,
});

export const conditions = {
    airborne: defineCondition({
        name: 'Airborne',
        icon: 'M4 9.5 L12 1.5 L20 9.5 L20 13 L12 5 L4 13 Z M4 16.5 L12 8.5 L20 16.5 L20 20 L12 12 L4 20 Z M7 21.5 L17 21.5 L17 23 L7 23 Z',
        description: 'In the air, and helpless until they land.',
        theme: AIR_THEME,
        vfx: { lifts: true },
        seconds: 1.2,
        stuns: true,
    }),
    pinned: defineCondition({
        name: 'Pinned',
        icon: 'M0.81 2.41 L8.43 12.4 L7.71 12.94 L8.2 13.58 L9.15 13.35 L9.26 16.79 L15.2 18.8 L14.83 12.54 L11.54 11.53 L12.01 10.67 L11.53 10.03 L10.81 10.58 L3.19 0.59 Z M3 19 L23 19 L23 22 L3 22 Z',
        description: 'Held to one spot and slowed to a crawl. Struggling away from it breaks free.',
        theme: HELD_THEME,
        vfx: { mark: 'pin' },
        seconds: 5,
        moveFactor: 0.15,
        tether: 2.5,
        holds: true,
    }),
    immobilized: defineCondition({
        name: 'Immobilized',
        icon: 'M10.5 0.5 L10.5 9.3 L9.6 9.3 L9.6 10.1 L10.5 10.5 L8.4 13.3 L12 18.5 L15.6 13.3 L13.5 10.5 L14.4 10.1 L14.4 9.3 L13.5 9.3 L13.5 0.5 Z M1 19.5 L23 19.5 L23 22.5 L1 22.5 Z M2.5 16.3 L7.5 16.6 L7 18.3 Z M21.5 16.3 L16.5 16.6 L17 18.3 Z M4.5 12 L8.6 15.4 L7.5 16.3 Z M19.5 12 L15.4 15.4 L16.5 16.3 Z',
        description: "Can't move at all, but can still attack.",
        theme: HELD_THEME,
        vfx: { mark: 'pin' },
        seconds: 3,
        moveFactor: 0,
        holds: true,
    }),
} satisfies Record<string, BuffDef>;
