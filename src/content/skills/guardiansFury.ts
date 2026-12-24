import type { BuffDef, SelfContext } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { SAP_THEME } from '../treeSap.ts';

const COST = 5;
/** The part of its reach beyond which a slash is at its strongest. */
const EDGE = 0.7;

const getCost = ({ stacksOf }: Pick<SelfContext, 'stacksOf'>) => COST + stacksOf('fury');

/** How many slashes she has made in a row. It ends soon after the last one. */
export const fury: BuffDef = {
    name: 'Guardian’s Fury',
    description: 'Each slash reaches further than the last, and costs 1 more sap.',
    onlyWhereMarked: true,
    icon: 'M3 3 C12 2 20 7 21 17 C17 10 11 7 3 7 Z M3 10 C9 10 13.5 13 15 20 C11.5 16 8 14 3 14 Z',
    theme: SAP_THEME,
    seconds: 0.75,
    maxStacks: 100,
};

/** Slash after slash for as long as there is sap, each wider than the last. */
export const guardiansFury = definePlayerSkill({
    name: 'Guardian’s Fury',
    description: ({ damage, edge, growth }) =>
        `Hold to slash everyone in front of you for ${damage} damage, over and over. Enemies at the far edge take another ${edge}.\nEach slash in a row reaches ${growth}% further.\nCosts ${COST} sap, and 1 more for each slash in a row.`,
    icon: fury.icon ?? '',
    theme: SAP_THEME,
    vfx: {
        cast: 'slash',
        pose: { melee: 'slash', ranged: 'wideShot', otherwise: 'castBack' },
    },

    scales: { damage: 'attack', edge: 'spell' },
    adds: { damage: { spell: 0.5 }, growth: { spell: 0.1 } },
    windup: 0.16,
    recovery: 0.2,
    moveFactor: 0.55,
    area: { range: 3.6, arc: toRadians(110) },
    // The growth is in percent.
    values: { damage: 1.5, edge: 2.5, growth: 8 },
    reachBy: ({ growth }, { stacksOf }) => 1 + (growth / 100) * stacksOf('fury'),
    canUse: (self) => self.stacksOf('sap') >= getCost(self),
    getReadiness: (self) => Math.min(1, self.stacksOf('sap') / getCost(self)),
    changeSelf(self) {
        self.take('sap', getCost(self));
        self.give('fury');
    },
    async execute(ctx) {
        const { damage, edge } = ctx.values;
        const { x, y } = ctx.user.position;
        await Promise.all(
            ctx.targets({ by: 'body', damage }).map(({ position }, index, targets) => {
                const distance = Math.hypot(position.x - x, position.y - y);
                const isAtEdge = distance >= ctx.range * EDGE;
                return ctx.damage(targets[index]!, damage + (isAtEdge ? edge : 0));
            }),
        );
    },
});
