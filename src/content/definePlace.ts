import type { Mood, RoomChoice, RoomPiece, TilesetDef } from '../sim/api.ts';
import type { Modifier } from './eliteModifiers.ts';
import type { Monster, Newcomer } from './riftCasts.ts';

/** Something large that can stand in the rooms of a place, as the rift workshop offers it. */
export interface PieceDef {
    name: string;
    piece: RoomPiece;
    /** How many cells it covers at first. One that fills a block always does. */
    columns: number;
    rows: number;
}

/** How the rooms of a place are strung together. All of it as in `DungeonOptions`, for its rolled rooms too. */
export interface LayoutDef {
    path: number;
    /** The fewest and most side rooms. */
    branches: readonly [number, number];
    loops: number;
    /**
     * For how many rooms between the first and the last there are monsters. Where a place has fewer, these share them, so
     * that every place comes to as many.
     */
    fights: number;
    /** The same for its side rooms: the fewest and most fights and chests in all of them. One in each if missing. */
    sides?: readonly [number, number];
    room: readonly [number, number];
    end: number;
}

/** Who is at the end of the rifts in a place, and whether anyone comes there. */
type Ending =
    | {
          boss: Monster;
          /** Modifiers that don't suit the way it fights. */
          bossNever?: readonly Modifier[];
          /** What everyone is told once the boss is dead. */
          victory: string;
          /** Whether rifts are here by chance, or only when somebody asks for this place, as while it is unfinished. */
          opens: 'byChance' | 'whenAsked';
      }
    /** Nobody yet, so one only gets there by asking. The way home stands where the boss would. */
    | { boss?: undefined; bossNever?: undefined; victory?: undefined; opens?: undefined };

/** A place that rifts can be: a memory of the Bloom, see docs/barges.md. All that sets it apart from the others is here. */
export type PlaceDef = Ending & {
    /** Who first shows up at each rift level, see `riftCasts.ts`. */
    monsters: readonly (readonly Newcomer[])[];
    /** How it looks and sounds. */
    /** Every place has a mood of its own (the user, 2026-12-29). */
    tileset: TilesetDef & { mood: Mood };
    /**
     * Its rooms, and how likely each is. Some of them have to lead straight on, and to a side room, as rolled ones always
     * do, see `listMissingRooms`.
     */
    rooms: readonly RoomChoice[];
    layout: LayoutDef;
    /** What the rift workshop offers for them. */
    pieces: readonly PieceDef[];
};
