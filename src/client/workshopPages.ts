/**
 * The tools for making the game, each a page of its own. The terminal opens them, and each leads to the others. They are here
 * as the game can't use anything from their folders.
 */
export const WORKSHOP_PAGES = {
    /** See `src/workshop`. */
    items: { name: 'Item Workshop', address: '/workshop' },
    /** See `src/soundLibrary`. */
    sounds: { name: 'Sound Workshop', address: '/sounds' },
    /** See `src/numberWorkshop`. */
    numbers: { name: 'Number Workshop', address: '/numbers' },
    /** See `src/riftWorkshop`. */
    rifts: { name: 'Rift Workshop', address: '/rifts' },
} as const satisfies Readonly<Record<string, { name: string; address: string }>>;

export type WorkshopPage = keyof typeof WORKSHOP_PAGES;
