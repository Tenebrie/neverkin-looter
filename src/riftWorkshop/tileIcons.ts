import type { DoorMark } from '../sim/roomPlan.ts';
import type { MarkKind } from './drawing.ts';
import { DOOR_COLORS, PLAN_COLORS, THING_COLORS } from './planColors.ts';
import type { Shape } from './strokes.ts';

// What the tiles of the palette show.

/** How many units the side of an icon here has. */
export const ICON_GRID = 30;

/** How something looks in the palette, with SVG path data for its icon. */
export interface TileLook {
    name: string;
    icon: string;
    color: string;
}

export const SHAPE_LOOKS: Readonly<Record<Shape, TileLook>> = {
    rectangle: { name: 'Rectangle', icon: 'M4 8h22v14H4z', color: PLAN_COLORS.tool },
    round: {
        name: 'Round',
        icon: 'M3 15a12 9 0 1 0 24 0a12 9 0 1 0-24 0z',
        color: PLAN_COLORS.tool,
    },
    brush: {
        name: 'Brush',
        icon: 'M5 24q1-7 6-8l3 3q-1 6-9 5z M13 14L24 4l2 2-10 11z',
        color: PLAN_COLORS.tool,
    },
};

export const MARK_LOOKS: Readonly<Record<MarkKind, TileLook>> = {
    door: { name: 'Door', icon: 'M8 26V6h14v20z M18 15h2v3h-2z', color: THING_COLORS.door },
    group: {
        name: 'Monsters',
        icon: 'M5 11a5 5 0 1 0 10 0a5 5 0 1 0-10 0z M15 13a5 5 0 1 0 10 0a5 5 0 1 0-10 0z M9 21a5 5 0 1 0 10 0a5 5 0 1 0-10 0z',
        color: THING_COLORS.group,
    },
    pillar: {
        name: 'Pillar',
        icon: 'M7 15a8 8 0 1 0 16 0a8 8 0 1 0-16 0z',
        color: THING_COLORS.pillar,
    },
    clutter: {
        name: 'Clutter',
        icon: 'M4 5h4v17h18v4H4z M11 13h6v6h-6z M19 15h4v4h-4z',
        color: THING_COLORS.clutter,
    },
    water: {
        name: 'Water',
        icon: 'M3 8q4-4 8 0t8 0 8 0v4q-4 4-8 0t-8 0-8 0z M3 18q4-4 8 0t8 0 8 0v4q-4 4-8 0t-8 0-8 0z',
        color: THING_COLORS.water,
    },
    chest: {
        name: 'Chest',
        icon: 'M5 14q0-7 10-7t10 7v10H5z M13 14h4v4h-4z',
        color: THING_COLORS.chest,
    },
    arrival: {
        name: 'Arrival',
        icon: 'M15 3q8 0 8 8 0 6-8 16Q7 17 7 11q0-8 8-8z M15 8a3 3 0 1 0 .01 0z',
        color: THING_COLORS.arrival,
    },
    boss: {
        name: 'Boss',
        icon: 'M4 9l6 5 5-9 5 9 6-5-2 15H6z M7 25h16v2H7z',
        color: THING_COLORS.boss,
    },
};

/** What a door is for, with the sign on it: the boss at the end of the main path, or the chest at the end of a side path. */
export const DOOR_LOOKS: Readonly<Record<DoorMark, Omit<TileLook, 'icon'> & { icon?: string }>> = {
    any: { name: 'Any', color: DOOR_COLORS.any },
    main: { name: 'Main', icon: MARK_LOOKS.boss.icon, color: DOOR_COLORS.main },
    side: { name: 'Side', icon: MARK_LOOKS.chest.icon, color: DOOR_COLORS.side },
};

/** One that fills a block is one, others stand in a row, and those on a spot leave space around them. */
export const PIECE_ICONS = {
    block: 'M4 8q0-2 2-2h18q2 0 2 2v14q0 2-2 2H6q-2 0-2-2z M8 10h14v10H8z',
    cell: 'M3 10h11v11H3z M16 10h11v11H16z M6 13h5v5H6z M19 13h5v5h-5z',
    spot: 'M4 4h22v22H4z M6 6v18h18V6z M10 15a5 5 0 1 0 10 0a5 5 0 1 0-10 0z',
} as const;

const SVG = 'http://www.w3.org/2000/svg';

export function makeIcon({ icon, color }: Pick<TileLook, 'icon' | 'color'>): SVGSVGElement {
    const picture = document.createElementNS(SVG, 'svg');
    picture.setAttribute('viewBox', `0 0 ${ICON_GRID} ${ICON_GRID}`);
    const path = document.createElementNS(SVG, 'path');
    for (const [name, value] of Object.entries({ d: icon, fill: color, 'fill-rule': 'evenodd' }))
        path.setAttribute(name, value);
    picture.append(path);
    return picture;
}
