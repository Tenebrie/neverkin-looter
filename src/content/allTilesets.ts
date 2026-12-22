import type { TilesetDef } from '../sim/api.ts';
import { drownedHarbour } from './tilesets/drownedHarbour.ts';

/** How rifts can look: the memories of the Bloom, see docs/barges.md. */
export const tilesets = { drownedHarbour } satisfies Record<string, TilesetDef>;
