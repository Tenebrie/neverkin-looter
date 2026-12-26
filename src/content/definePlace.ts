import type { RoomChoice, RoomPiece, TilesetDef } from '../sim/api.ts';
import type { Monster, Newcomer } from './riftCasts.ts';

/** Something large that can stand in the rooms of a place, as the rift workshop offers it. */
export interface PieceDef {
    name: string;
    piece: RoomPiece;
    /** How many cells it covers at first. One that fills a block always does. */
    columns: number;
    rows: number;
}

/** A place that rifts can be: a memory of the Bloom, see docs/barges.md. All that sets it apart from the others is here. */
export interface PlaceDef {
    /** How it looks and sounds. */
    tileset: TilesetDef;
    /**
     * Its rooms, and how likely each is. Some of them have to lead straight on, and to a side room, as rolled ones always
     * do, see `listMissingRooms`.
     */
    rooms: readonly RoomChoice[];
    /** What the rift workshop offers for them. */
    pieces: readonly PieceDef[];
    /** Who first shows up at each rift level, see `riftCasts.ts`. */
    monsters: readonly (readonly Newcomer[])[];
    boss: Monster;
    /** What everyone is told once the boss is dead. */
    victory: string;
}
