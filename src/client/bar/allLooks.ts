import type { VesselStyle } from '../../sim/vfx.ts';
import { handLook } from './handLook.ts';
import { sapLook } from './sapLook.ts';
import type { VesselLook } from './vesselLook.ts';

export const LOOKS: Readonly<Record<VesselStyle, VesselLook>> = {
    hand: handLook,
    sap: sapLook,
};
