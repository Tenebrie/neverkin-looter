import type { RoomChoice, TilesetDef } from '../sim/api.ts';
import type { Monster, Newcomer } from './riftCasts.ts';

/** A place that rifts can be: a memory of the Bloom, see docs/barges.md. All that sets it apart from the others is here. */
export interface PlaceDef {
    /** How it looks and sounds. */
    tileset: TilesetDef;
    /**
     * Its rooms, and how likely each is. There has to be one on the way with doors on all four sides, which a rolled one
     * always has.
     */
    rooms: readonly RoomChoice[];
    /** Who first shows up at each rift level, see `riftCasts.ts`. */
    monsters: readonly (readonly Newcomer[])[];
    boss: Monster;
    /** What everyone is told once the boss is dead. */
    victory: string;
}
