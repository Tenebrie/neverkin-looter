import type { BuffDef, SelfContext, Vec2 } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { costsSap, SAP_THEME } from '../treeSap.ts';
import { forBriar } from '../forestLook.ts';

export const FURY_COST = 5;
/** The part of its reach beyond which a slash is at its strongest. */
const EDGE = 0.7;

/** How many slashes she has made in a row. It ends soon after the last one. */
export const fury: BuffDef = {
    name: 'Guardian’s Fury',
    description: 'Each slash reaches further than the last, and each volley spreads wider',
    onlyWhereMarked: true,
    icon: 'M3 3 C12 2 20 7 21 17 C17 10 11 7 3 7 Z M3 10 C9 10 13.5 13 15 20 C11.5 16 8 14 3 14 Z',
    theme: SAP_THEME,
    seconds: 0.75,
    maxStacks: 100,
};

/** What Guardian’s Fury has in common with every weapon. */
export const FURY = {
    damage: 0.6,
    adds: { spell: 0.2 },
    /** What it deals on top where it is at its strongest. */
    edge: 0.35,
    /** Light attacks only, so two weapons take turns, each as fast as it is. */
    hands: { twoWeapons: 'inTurn' },
    pace: { windup: 0.16, recovery: 0.2, moveFactor: CAST_PACE },
    cost: {
        ...costsSap(FURY_COST),
        changeSelf(self: SelfContext) {
            self.take('sap', FURY_COST);
            self.give('fury');
        },
    },
} as const;

/** Slash after slash for as long as there is sap, each wider than the last. */
export const guardiansFury = definePlayerSkill({
    name: 'Guardian’s Fury',
    description: ({ damage, edge, growth }) =>
        `Hold to slash everyone in front of you for ${damage} damage, over and over. Enemies at the far edge take another ${edge}.\nEach slash in a row reaches ${growth}% further.\nCosts ${FURY_COST} sap.`,
    icon: fury.icon ?? '',
    ...forBriar('secondary'),
    vfx: {
        ...{ cast: 'slash', castEdge: EDGE },
        // A thud on everyone, whatever the blade.
        ...{ strike: { material: 'blunt' }, impact: 'blow' },
        pose: { melee: 'slash', ranged: 'wideShot', otherwise: 'castBack' },
    },

    needs: 'melee',
    variations: ['guardiansFuryVolley'],
    scales: { damage: 'attack', edge: 'spell' },
    adds: { damage: FURY.adds, growth: { spell: 0.03 } },
    ...FURY.hands,
    ...FURY.pace,
    area: { range: 3.6, arc: toRadians(110), widens: 1 },
    // The growth is in percent.
    values: { damage: FURY.damage, edge: FURY.edge, growth: 8 },
    reachBy: ({ growth }, { stacksOf }) => 1 + (growth / 100) * stacksOf('fury'),
    ...FURY.cost,
    execute(ctx) {
        const { damage, edge } = ctx.values;
        const { x, y } = ctx.user.position;
        const damageAt = (at: Readonly<Vec2>) =>
            damage + (Math.hypot(at.x - x, at.y - y) >= ctx.range * EDGE ? edge : 0);
        for (const target of ctx.targets({ by: 'body', damage: damageAt }))
            void ctx.damage(target, damageAt(target.position));
    },
});
