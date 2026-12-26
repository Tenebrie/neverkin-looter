import type { DoorMark } from '../sim/roomPlan.ts';
import type { Thing } from './drawing.ts';

// The colours of the drawing, which nothing else in the workshops has. The ground is the blue-grey of the pages around it, so
// that what stands there is what one sees first.

export const PLAN_COLORS = {
    /** Where one can draw. */
    area: '#0c0e15',
    lines: '#ffffff0d',
    /** Two of them, for cells to count. */
    floor: ['#454e67', '#4d5771'],
    wall: '#232b40',
    /** Cells with something wrong. */
    wrong: '#ff5f5f70',
    /** What is chosen, and what is about to be drawn or erased. */
    picked: '#f4f5fa',
    drawn: '#f4f5fa59',
    erased: '#ff8f8f',
    erasedCells: '#ff8f8f66',
    /** On a group of monsters. */
    number: '#2a120c',
    /** The sign on a door. */
    sign: '#1c1a10',
    /** Shapes to draw with, and the small pictures of rooms. */
    tool: '#a9b4d0',
} as const;

/** The arrow for the character in the game, unlike anything that is drawn. */
export const CHARACTER_COLORS = { fill: '#ffffff', edge: '#0c0e15' } as const;

/** What stands in a room. Pieces are told apart by their names. */
export const THING_COLORS: Readonly<Record<Thing['kind'], string>> = {
    door: '#f0e2ba',
    group: '#f58d62',
    pillar: '#a3aecb',
    clutter: '#8cc79a',
    water: '#2f6f83',
    chest: '#ffbf3d',
    arrival: '#6fc6ff',
    boss: '#c99bff',
    piece: '#c4a284',
};

/** Doors by what they are for, as the lamps that stand at the main path and at side paths in a rift. */
export const DOOR_COLORS: Readonly<Record<DoorMark, string>> = {
    any: THING_COLORS.door,
    main: '#ffc930',
    side: '#6aa8ff',
};
