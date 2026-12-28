import type { BuffDef } from '../../sim/api.ts';
import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import { forBriar } from '../forestLook.ts';
import { costsSap, SAP_THEME } from '../treeSap.ts';

const COST = 7;
/** The part of the usual knockback that is left, so that nobody is pushed out of it. */
const KNOCKBACK = 0.3;
const ICON =
    'M3 3 C12 2 20 7 21 17 C17 10 11 7 3 7 Z M3 10 C9 10 13.5 13 15 20 C11.5 16 8 14 3 14 Z';

/** How many attacks she has made in a row. It ends soon after the last one. */
export const fury: BuffDef = {
    name: 'Guardian’s Fury',
    description: 'Each attack covers more ground than the last',
    onlyWhereMarked: true,
    icon: ICON,
    theme: SAP_THEME,
    // Longer than the slowest weapon needs for one.
    seconds: 1.2,
    maxStacks: 100,
};

const sap = costsSap(COST);

/** One heavy attack after another for as long as there is sap, each larger than the last. */
export const guardiansFury = defineWeaponSkill('guardiansFury', 'spear', {
    name: 'Guardian’s Fury',
    description: ({ growth }) =>
        `Hold to keep attacking. Each attack in a row has another +${growth}% [[Area of Effect]].\n${Math.round((1 - KNOCKBACK) * 100)}% less knockback.\nEach costs ${COST} [[Tree Sap]].`,
    icon: ICON,
    ...forBriar('secondary'),
    ...sap,

    scales: { damage: 'attack' },
    adds: { damage: { spell: 0.2 }, growth: { spell: 0.08 } },
    pace: { windup: 0.23, recovery: 0.27 },
    combo: 'heavy',
    knockback: KNOCKBACK,
    // The growth is in percent.
    values: { damage: 0.7, growth: 20 },
    growsBy: ({ growth }, { stacksOf }) => (growth / 100) * stacksOf('fury'),
    changeSelf(self) {
        sap.changeSelf(self);
        self.give('fury');
    },
});
