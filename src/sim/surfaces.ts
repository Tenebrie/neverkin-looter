import type { Content } from './content.ts';
import { isInside } from './dungeon.ts';
import type { Outline } from './rectangles.ts';
import { toLocal, toOutline } from './rectangles.ts';
import type { Rift } from './rift.ts';
import type { Vec2 } from './world.ts';

/** What one walks on, which is heard in every step. */
export const SURFACES = ['wood', 'metal', 'stone'] as const;
export type Surface = (typeof SURFACES)[number];

/** Of a town without decks, and of a rift without a look. */
const BARE_GROUND: Surface = 'stone';

const isOn = (outline: Outline, place: Readonly<Vec2>): boolean => {
    const { x, y } = toLocal(outline, place);
    return Math.abs(x) <= outline.halfWidth && Math.abs(y) <= outline.halfDepth;
};

/** Tells what someone stands on. Where decks overlap, it is the one that the town lists first. */
export function createSurfaceFinder({ room, tilesets = {} }: Pick<Content, 'room' | 'tilesets'>) {
    const decks = (room.decks ?? []).map((deck) => ({
        outline: toOutline(deck),
        surface: deck.surface,
    }));
    return (rift: Pick<Rift, 'dungeon' | 'tileset'> | null, place: Readonly<Vec2>): Surface => {
        if (rift && isInside(rift.dungeon, place)) {
            const tileset = tilesets[rift.tileset ?? Object.keys(tilesets)[0] ?? ''];
            return tileset?.ground.surface ?? BARE_GROUND;
        }
        return decks.find(({ outline }) => isOn(outline, place))?.surface ?? BARE_GROUND;
    };
}
