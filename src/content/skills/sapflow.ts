import type { Actor, BuffDef, SkillContext } from '../../sim/api.ts';
import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { costsSap, SAP_THEME } from '../treeSap.ts';
import { forBriar } from '../forestLook.ts';

const COST = 40;
/** A share of the maximum health of whoever is healed. */
const HEALING = 0.3;
const percent = (share: number) => `${Math.round(share * 100)}%`;
const SECONDS = 6;
/** How wide the sap bursts over whoever it strikes, in metres. */
const STRIKE_RADIUS = 1.3;
const ICON =
    'M12 2 C16 8 19 11.5 19 15 A7 7 0 0 1 5 15 C5 11.5 8 8 12 2 Z M11 11 L11 14 L8 14 L8 16 L11 16 L11 19 L13 19 L13 16 L16 16 L16 14 L13 14 L13 11 Z';

/** Using it again adds to what is still to come. */
export const sapflowing: BuffDef = {
    name: 'Sapflow',
    description: `Restores health over ${SECONDS} s`,
    // The skill has the same name.
    onlyWhereMarked: true,
    icon: ICON,
    theme: SAP_THEME,
    vfx: { mark: 'sprouts' },
    seconds: SECONDS,
};

/**
 * The ally to strike: of those in reach, whoever is closest to the cursor, but someone unhurt only if nobody else needs it.
 * What a skill has summoned, such as the copy that The Fool leaves, takes it from nobody.
 */
function chooseAlly(ctx: SkillContext, reach: number) {
    const { user, aim } = ctx;
    const isUnhurt = (one: Actor) => one.health >= ctx.maxHealthOf(one);
    const measure = ({ position }: Actor) => Math.hypot(position.x - aim.x, position.y - aim.y);
    const [chosen] = ctx
        .friends(user.position, reach)
        .filter(({ id, summoned }) => id !== user.id && !summoned)
        .sort((a, b) => Number(isUnhurt(a)) - Number(isUnhurt(b)) || measure(a) - measure(b));
    return chosen;
}

/** Strikes an ally with sap, and always herself. Nobody has to hit anyone with it. */
export const sapflow = definePlayerSkill({
    name: 'Sapflow',
    description: ({ healing, later }) =>
        `Restore ${percent(healing - later)} of maximum health to yourself and to the ally closest to the cursor, hurt ones first, and another ${percent(later)} over ${SECONDS} s. Using it again adds to that.\nCosts ${COST} [[Tree Sap]].`,
    icon: ICON,
    ...forBriar('support'),
    vfx: { pose: 'castOnSelf', explosion: 'sapStrike' },

    windup: 0.14,
    recovery: 0.28,
    cooldown: 1,
    moveFactor: CAST_PACE,
    area: { range: 1, arc: toRadians(60) },
    /** `later` is the part of the healing that comes over time. */
    values: { healing: HEALING, later: 0.1, reach: 12 },
    ...costsSap(COST, { hue: -6, light: 0.03 }),
    // Once she is hurt enough that none of it is wasted, and has the sap for it.
    shines: (self) => self.stacksOf('sap') >= COST && self.healthLeft <= 1 - HEALING,
    execute(ctx) {
        const { healing, later, reach } = ctx.values;
        const strike = (friend: Actor, unforeseen: boolean) => {
            ctx.show(friend.position, STRIKE_RADIUS, { unforeseen });
            const most = ctx.maxHealthOf(friend);
            ctx.heal(friend, (healing - later) * most);
            ctx.give(friend, 'sapflowing', { healing: later * most });
        };
        const [self] = ctx.friends(ctx.user.position, 0).filter(({ id }) => id === ctx.user.id);
        if (self) strike(self, false);
        // Only the server knows for certain who is hurt and where they are, so that it is seen on whoever is healed.
        const ally = chooseAlly(ctx, reach);
        if (ally) strike(ally, true);
    },
});
