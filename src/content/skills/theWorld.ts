import { CAST_PACE, definePlayerSkill, toRadians } from '../defineSkill.ts';
import { tarotBuffs, WORLD_SECONDS } from '../tarotCards.ts';

/** The last card of the deck, after which there are always more. */
export const theWorld = definePlayerSkill({
    name: 'The World',
    description: () => `For ${WORLD_SECONDS} s, cards you play stay in your hand.`,
    icon: tarotBuffs.theWorld.icon,
    theme: tarotBuffs.theWorld.theme,
    vfx: { cast: 'nova', pose: 'raise' },
    category: 'offense',

    windup: 0.24,
    recovery: 0.3,
    cooldown: 45,
    moveFactor: CAST_PACE,
    area: { range: 3, arc: toRadians(360) },
    changeSelf: (self) => self.give('theWorld'),
    execute() {},
});
