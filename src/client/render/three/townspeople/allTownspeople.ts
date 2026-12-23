import type { TownspersonName } from '../../renderer.ts';
import { bartender } from './bartender.ts';
import { clerk } from './clerk.ts';
import { cook } from './cook.ts';
import { curioDealer } from './curioDealer.ts';
import { gambler } from './gambler.ts';
import { gardener } from './gardener.ts';
import { mechanic } from './mechanic.ts';
import { partsDealer } from './partsDealer.ts';
import { tailor } from './tailor.ts';
import { technician } from './technician.ts';
import type { Townsperson } from './townsperson.ts';

/** Everyone who lives in the town. Where they stand is in `src/content/town.ts`. */
export const townspeople: Readonly<Record<TownspersonName, Townsperson>> = {
    clerk,
    mechanic,
    cook,
    partsDealer,
    gardener,
    curioDealer,
    tailor,
    bartender,
    gambler,
    technician,
};
