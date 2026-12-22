import type { Actor } from './world.ts';

/** The part of its unit's reward that one monster is worth, see `Actor.unit`. */
export const getUnitShare = ({ unit }: Pick<Actor, 'unit'>): number => 1 / (unit?.size ?? 1);
