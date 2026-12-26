import { bentQuay } from './rooms/bentQuay.ts';
import { bigHubLikeHallway } from './rooms/bigHubLikeHallway.ts';
import { boatSheds } from './rooms/boatSheds.ts';
import { brokenWall } from './rooms/brokenWall.ts';
import { cargoYard } from './rooms/cargoYard.ts';
import { dryDock } from './rooms/dryDock.ts';
import { longQuay } from './rooms/longQuay.ts';
import { quayCrossing } from './rooms/quayCrossing.ts';
import { warehouseRing } from './rooms/warehouseRing.ts';
import type { RoomPlan } from '../sim/api.ts';

/** Every drawn room, whether or not a place has it. `npm run rooms:apply` adds to these. */
export const rooms = {
    bentQuay,
    bigHubLikeHallway,
    boatSheds,
    brokenWall,
    cargoYard,
    dryDock,
    longQuay,
    quayCrossing,
    warehouseRing,
} satisfies Record<string, RoomPlan>;
