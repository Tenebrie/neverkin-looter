import { drownedHarbour } from './places/drownedHarbour.ts';
import type { PlaceDef } from './definePlace.ts';

/** Where rifts can be. */
export const places = { drownedHarbour } satisfies Record<string, PlaceDef>;

export type PlaceName = keyof typeof places;

/** How each of them looks, by the same names. */
export const tilesets = Object.fromEntries(
    Object.entries(places).map(([name, { tileset }]) => [name, tileset]),
) as { [Name in PlaceName]: (typeof places)[Name]['tileset'] };
