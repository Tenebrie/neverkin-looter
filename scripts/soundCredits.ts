// Says how much of the allowance for buying sounds is left: `npm run sounds:credits`
import { ALLOWANCE, countCreditsLeft, readBoughtSounds } from './boughtSounds.ts';

console.log(`${countCreditsLeft(readBoughtSounds())} of ${ALLOWANCE} credits are left`);
