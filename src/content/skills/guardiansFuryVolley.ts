import { SHOT_FLIGHT } from '../attacks/attackShapes.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { forBriar } from '../forestLook.ts';
import { flyAsFan } from '../straightFlight.ts';
import { FURY, FURY_COST } from './guardiansFury.ts';

/** As wide as a fan gets, in degrees. After that it only gets denser, as nothing should fly backwards. */
const WIDEST = 150;
/** The part of its reach after which a thorn is charged, about 5 m. */
const CHARGED = 0.55;

/**
 * What Guardian's Fury is with a weapon that shoots. The fan widens a little more slowly than it gains thorns, and
 * never has a gap that whoever she aims at fits through.
 */
export const guardiansFuryVolley = definePlayerSkill({
    name: 'Guardian’s Fury',
    description: ({ damage, shots, edge, again }) =>
        `Hold to shoot a fan of ${shots} thorns, over and over. Each deals ${damage} damage to the first enemy in its way, or ${again}% of that to one whom the same fan has already hit. Thorns charge as they fly, and deal another ${edge} from half way on.\nEach fan in a row is wider than the last, and every second one has another thorn.\nCosts ${FURY_COST} sap.`,
    // Three thorns that fly apart.
    icon:
        'M12 1 L14.4 8 L13 8 L13 20 L11 20 L11 8 L9.6 8 Z ' +
        'M2 5.5 L8.2 9.6 L7 10.4 L11 19.4 L9.4 20.2 L5.3 11.2 L3.9 11.9 Z ' +
        'M22 5.5 L15.8 9.6 L17 10.4 L13 19.4 L14.6 20.2 L18.7 11.2 L20.1 11.9 Z',
    ...forBriar('secondary'),
    vfx: { cast: 'thorn', castLands: true, castEdge: CHARGED, impact: 'blow', pose: 'wideShot' },

    needs: 'ranged',
    scales: { damage: 'attack', edge: 'spell' },
    adds: { damage: FURY.adds },
    ...FURY.hands,
    ...FURY.pace,
    area: { range: 9, arc: toRadians(20) },
    // The spread is in degrees. The growth is in percent, and so is what further thorns deal to the same enemy.
    values: {
        damage: FURY.damage,
        shots: 3,
        spread: 20,
        growth: 20,
        width: 0.35,
        edge: FURY.edge,
        again: 20,
    },
    fanBy({ shots, spread, growth }, { stacksOf }) {
        const before = stacksOf('fury');
        const wide = Math.min(WIDEST, spread * (1 + (growth / 100) * before));
        return { shots: shots + Math.ceil(before / 2), arc: toRadians(wide) };
    },
    ...FURY.cost,
    // Once they are on their way, they fly on without her.
    outlivesUser: true,
    execute(ctx) {
        const { damage, width, edge, again } = ctx.values;
        const damageAt = (flown: number) => damage + (flown >= ctx.range * CHARGED ? edge : 0);
        return flyAsFan(ctx, { damageAt, again: again / 100, width, seconds: SHOT_FLIGHT });
    },
});
