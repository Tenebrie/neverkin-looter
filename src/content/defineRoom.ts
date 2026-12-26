import type { RoomPlan } from '../sim/api.ts';
import type { props } from './allProps.ts';

/** A room for rifts, as drawn. What the characters mean is in `RoomPlan`, and a place lists it to have it. */
export const defineRoom = (plan: RoomPlan<keyof typeof props>): RoomPlan => plan;
