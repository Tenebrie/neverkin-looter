import { atrium } from './rooms/atrium.ts';
import { baggageRoom } from './rooms/baggageRoom.ts';
import { bentQuay } from './rooms/bentQuay.ts';
import { bigHubLikeHallway } from './rooms/bigHubLikeHallway.ts';
import { boardingHall } from './rooms/boardingHall.ts';
import { boatSheds } from './rooms/boatSheds.ts';
import { boutique } from './rooms/boutique.ts';
import { brokenWall } from './rooms/brokenWall.ts';
import { cabinSuite } from './rooms/cabinSuite.ts';
import { cargoYard } from './rooms/cargoYard.ts';
import { diningSaloon } from './rooms/diningSaloon.ts';
import { dryDock } from './rooms/dryDock.ts';
import { entrance } from './rooms/entrance.ts';
import { foodCourt } from './rooms/foodCourt.ts';
import { fountainCourt } from './rooms/fountainCourt.ts';
import { grandStaircase } from './rooms/grandStaircase.ts';
import { landing } from './rooms/landing.ts';
import { longQuay } from './rooms/longQuay.ts';
import { musicRoom } from './rooms/musicRoom.ts';
import { promenade } from './rooms/promenade.ts';
import { quayCrossing } from './rooms/quayCrossing.ts';
import { shipGalley } from './rooms/shipGalley.ts';
import { shipPlaceholderEnd } from './rooms/shipPlaceholderEnd.ts';
import { shipPromenade } from './rooms/shipPromenade.ts';
import { showroom } from './rooms/showroom.ts';
import { teaParlor } from './rooms/teaParlor.ts';
import { teaWindow } from './rooms/teaWindow.ts';
import { trolleyBay } from './rooms/trolleyBay.ts';
import { warehouseRing } from './rooms/warehouseRing.ts';
import type { RoomPlan } from '../sim/api.ts';

/** Every drawn room, whether or not a place has it. `npm run rooms:apply` adds to these. */
export const rooms = {
    atrium,
    baggageRoom,
    bentQuay,
    bigHubLikeHallway,
    boardingHall,
    boatSheds,
    boutique,
    brokenWall,
    cabinSuite,
    cargoYard,
    diningSaloon,
    dryDock,
    entrance,
    foodCourt,
    fountainCourt,
    grandStaircase,
    landing,
    longQuay,
    musicRoom,
    promenade,
    quayCrossing,
    shipGalley,
    shipPlaceholderEnd,
    shipPromenade,
    showroom,
    teaParlor,
    teaWindow,
    trolleyBay,
    warehouseRing,
} satisfies Record<string, RoomPlan>;
