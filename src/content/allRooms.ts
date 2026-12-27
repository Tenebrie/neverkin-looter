import { atrium } from './rooms/atrium.ts';
import { bentQuay } from './rooms/bentQuay.ts';
import { bigHubLikeHallway } from './rooms/bigHubLikeHallway.ts';
import { boatSheds } from './rooms/boatSheds.ts';
import { boutique } from './rooms/boutique.ts';
import { brokenWall } from './rooms/brokenWall.ts';
import { cargoYard } from './rooms/cargoYard.ts';
import { dryDock } from './rooms/dryDock.ts';
import { entrance } from './rooms/entrance.ts';
import { foodCourt } from './rooms/foodCourt.ts';
import { fountainCourt } from './rooms/fountainCourt.ts';
import { landing } from './rooms/landing.ts';
import { longQuay } from './rooms/longQuay.ts';
import { promenade } from './rooms/promenade.ts';
import { quayCrossing } from './rooms/quayCrossing.ts';
import { showroom } from './rooms/showroom.ts';
import { teaParlor } from './rooms/teaParlor.ts';
import { teaWindow } from './rooms/teaWindow.ts';
import { trolleyBay } from './rooms/trolleyBay.ts';
import { warehouseRing } from './rooms/warehouseRing.ts';
import type { RoomPlan } from '../sim/api.ts';

/** Every drawn room, whether or not a place has it. `npm run rooms:apply` adds to these. */
export const rooms = {
    atrium,
    bentQuay,
    bigHubLikeHallway,
    boatSheds,
    boutique,
    brokenWall,
    cargoYard,
    dryDock,
    entrance,
    foodCourt,
    fountainCourt,
    landing,
    longQuay,
    promenade,
    quayCrossing,
    showroom,
    teaParlor,
    teaWindow,
    trolleyBay,
    warehouseRing,
} satisfies Record<string, RoomPlan>;
