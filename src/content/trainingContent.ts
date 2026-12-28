import type { ActorDef, Pen, PlacedMonster, Prop, Rng, TrainingDef } from '../sim/api.ts';
import { DUNGEON_ORIGIN } from '../sim/api.ts';
import { actors } from './allActors.ts';
import type { PlaceName } from './allPlaces.ts';
import { places } from './allPlaces.ts';
import type { PlaceDef } from './definePlace.ts';
import { eliteBuffs } from './eliteModifiers.ts';
import type { Pack } from './monsterPacks.ts';
import {
    createEasyPack,
    createMagicPack,
    createMixedPack,
    createRarePack,
    createSupportedPack,
} from './monsterPacks.ts';
import type { Spot } from './packPlacing.ts';
import { CELL, gather, getCrowdBuffs, joinUnits } from './packPlacing.ts';
import type { Cast, Monster, Newcomer } from './riftCasts.ts';
import { createCast } from './riftCasts.ts';

// Where fights are tried out: a safe middle, and around it a pen for each kind of pack of one place. A new monster gets
// its pen by being in `PlaceDef.monsters`. The rules are in `src/sim/pens.ts`.

/** The inside of a pen in cells, seen from its gate. */
const [WIDE, DEEP] = [6, 9];
/** From one pen to the next, with the wall between them. */
const STEP = WIDE + 1;
/** How far into a pen its pack stands, from 0 at the gate to 1 at the back. Far enough to be shot at from inside the gate. */
const PACK_AT = 0.68;
/** How many modifiers are tried for a pack that comes back, until they are others. */
const TRIES = 20;

const defs: Readonly<Record<PlaceName, PlaceDef>> = places;
const getPlace = (tileset: string | undefined): PlaceDef =>
    defs[
        tileset !== undefined && Object.hasOwn(defs, tileset)
            ? (tileset as PlaceName)
            : 'drownedHarbour'
    ];

const nameOf = (kind: Monster): string => (actors[kind] as ActorDef).name ?? kind;

interface PackKind {
    /** Tells it apart, see `Pen.pack`. */
    key: string;
    name: string;
    create: (rng: Rng, everyone: Cast) => Pack;
}

/** One for every monster, alone or with those that it helps, and then what is made of several or has modifiers. */
function listPackKinds({ monsters }: PlaceDef): PackKind[] {
    const kinds = monsters.flat();
    const own = (newcomer: Newcomer): PackKind => {
        const { kind, role } = newcomer;
        return {
            key: kind,
            name: nameOf(kind),
            create: (rng, everyone) =>
                role === 'support'
                    ? createSupportedPack(rng, everyone, kind)
                    : createEasyPack(rng, { ...everyone, melee: [kind], ranged: [kind] }),
        };
    };
    return [
        ...kinds.map(own),
        { key: 'mixed', name: 'Mixed pack', create: createMixedPack },
        { key: 'magic', name: 'Magic pack', create: createMagicPack },
        { key: 'rare', name: 'Rare pack', create: createRarePack },
    ];
}

/** How many pens are above the middle, and as many below it. One is on its left and one on its right. */
const countAcross = (pens: number): number => Math.max(1, Math.ceil(pens / 2) - 1);

/** A pen before it has a pack. Everything in cells, from the corner of the whole place. */
interface Plot {
    column: number;
    row: number;
    columns: number;
    rows: number;
    /** Which way it goes in from the gate. */
    into: Spot;
}

/** Where the middle begins, behind the outer wall and a pen, and how high it is. A pen on its side fits beside it. */
const [START, HEIGHT] = [1 + DEEP, WIDE + 2];

/** Clockwise from the top left. */
function listPlots(across: number): Plot[] {
    const end = START + across * STEP + 1;
    const upright = { columns: WIDE, rows: DEEP };
    const lying = { columns: DEEP, rows: WIDE, row: START + 1 };
    const starts = Array.from({ length: across }, (_, index) => START + 1 + index * STEP);
    return [
        ...starts.map((column) => ({ ...upright, column, row: 1, into: { x: 0, y: -1 } })),
        { ...lying, column: end, into: { x: 1, y: 0 } },
        ...starts
            .toReversed()
            .map((column) => ({ ...upright, column, row: START + HEIGHT, into: { x: 0, y: 1 } })),
        { ...lying, column: 1, into: { x: -1, y: 0 } },
    ];
}

/** Where a place in cells is in the world. */
const toWorld = ({ x, y }: Spot): Spot => ({
    x: DUNGEON_ORIGIN.x + x * CELL,
    y: DUNGEON_ORIGIN.y + y * CELL,
});

/** A place in a plot, from 0 at the gate to 1 at the back, and from -1 to 1 across. */
const placeIn = ({ column, row, columns, rows, into }: Plot, depth: number, aside = 0): Spot => {
    const along = depth - 0.5;
    return toWorld({
        x: column + columns / 2 + into.x * along * columns + (into.y * aside * columns) / 2,
        y: row + rows / 2 + into.y * along * rows - (into.x * aside * rows) / 2,
    });
};

/** How far to the side of a gate its lamps stand, so that they are just inside its walls. */
const LAMP_AT = 1 - 0.35 / ((WIDE * CELL) / 2);

/** Lamps beside the gate, and something in both corners at the back, where nobody has to walk. */
function furnish(plot: Plot, index: number, { props }: PlaceDef['tileset']): Prop[] {
    const { into } = plot;
    const facingOut = Math.atan2(0 - into.x, 0 - into.y);
    const corner = (aside: number, kind: string): Prop => ({
        ...{
            kind,
            position: placeIn(plot, 1 - 0.5 / DEEP, aside * (1 - 1 / WIDE)),
            turn: facingOut,
        },
    });
    const lamp = (aside: number): Prop => ({
        ...{ kind: props.sideLamp, position: placeIn(plot, 0, aside * LAMP_AT), turn: facingOut },
    });
    const kinds = props.corners;
    return [
        lamp(-1),
        lamp(1),
        corner(-1, kinds[index % kinds.length] ?? kinds[0]),
        corner(1, props.growth),
    ];
}

const listModifiers = (pack: readonly PlacedMonster[]): string =>
    [...new Set(pack.flatMap(({ buffs = {} }) => Object.keys(buffs)))]
        .filter((buff) => Object.hasOwn(eliteBuffs, buff))
        .sort()
        .join();

export const training: TrainingDef = {
    ambience: 'trainingHall',
    build(tileset) {
        const place = getPlace(tileset);
        const kinds = listPackKinds(place);
        const across = countAcross(kinds.length);
        const plots = listPlots(across).slice(0, kinds.length);
        const middle = {
            ...{ column: START, row: START, columns: across * STEP + 1, rows: HEIGHT },
        };
        const [columns, rows] = [middle.columns + 2 * START, middle.rows + 2 * START];
        const isFloor = (x: number, y: number) =>
            [middle, ...plots].some(
                (one) =>
                    x >= one.column &&
                    x < one.column + one.columns &&
                    y >= one.row &&
                    y < one.row + one.rows,
            );
        return {
            dungeon: {
                origin: { ...DUNGEON_ORIGIN },
                cell: CELL,
                rows: Array.from({ length: rows }, (_, y) =>
                    Array.from({ length: columns }, (_, x) => (isFloor(x, y) ? '.' : '#')).join(''),
                ),
                entrance: toWorld({ x: columns / 2, y: rows / 2 }),
            },
            props: plots.flatMap((plot, index) => furnish(plot, index, place.tileset)),
            pens: plots.flatMap((plot, index): Pen[] => {
                const kind = kinds[index];
                if (!kind) return [];
                return [
                    {
                        ...{ name: kind.name, pack: kind.key },
                        area: {
                            at: placeIn(plot, 0.5),
                            ...{ width: plot.columns * CELL, depth: plot.rows * CELL },
                        },
                        gate: placeIn(plot, 0),
                    },
                ];
            }),
        };
    },

    rollPack(rng, { pack, area: { at }, gate }, rift, players, last) {
        const { dungeon, tileset, level = 1, difficulty } = rift;
        const place = getPlace(tileset);
        const kind = listPackKinds(place).find(({ key }) => key === pack);
        if (!kind) return [];
        const everyone = createCast(place.monsters.flat());
        // The middle of the pen is halfway in.
        const along = (from: number, to: number) => from + (to - from) * 2 * PACK_AT;
        const spot = { x: along(gate.x, at.x), y: along(gate.y, at.y) };
        const facing = Math.atan2(gate.y - at.y, gate.x - at.x);
        const crowd = getCrowdBuffs(players, level, difficulty);
        const roll = () => {
            const camp = { dungeon, spot, chests: [], props: [], newcomers: [] };
            const units = gather(rng, kind.create(rng, everyone), camp);
            return joinUnits(units, crowd).map((monster) => ({ ...monster, facing }));
        };
        let rolled = roll();
        const before = last && listModifiers(last);
        for (let i = 0; i < TRIES && before && listModifiers(rolled) === before; i++)
            rolled = roll();
        return rolled;
    },
};
