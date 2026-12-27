import type { SkillDef, SkillValues, StrikeMaterial } from '../sim/api.ts';
import type { ItemTag } from './itemTags.ts';

/** What the skill bar needs, on top of the rules. */
type PlayerSkillDef<Values extends SkillValues> = SkillDef<Values> &
    Required<Pick<SkillDef<Values>, 'name' | 'description' | 'icon' | 'theme' | 'vfx'>> & {
        needs?: ItemTag | StrikeMaterial;
    };

/**
 * Defines a skill. `execute` and `description` know the names in `values`. It follows the mouse until
 * it takes effect, as anything else feels like it ignores the player.
 */
export const definePlayerSkill = <Values extends SkillValues>(
    def: PlayerSkillDef<Values>,
): PlayerSkillDef<Values> => ({ followsAim: true, ...def });

/** The dodge of a body, which has the colours of whichever class uses it. */
export const defineBodyDodge = <Values extends SkillValues>(
    def: Omit<PlayerSkillDef<Values>, 'theme'>,
): SkillDef<Values> => ({ followsAim: true, ...def });

/** The same for skills that nobody sees in a skill bar. */
export const defineMonsterSkill = <Values extends SkillValues>(def: SkillDef<Values>) => def;

/** The longest that a basic attack of a monster winds up, in seconds: one sees it coming, but can't walk away. */
export const LONGEST_BASIC_WINDUP = 0.25;

type BasicAttackDef<Values extends SkillValues> = Omit<SkillDef<Values>, 'vfx'> & {
    vfx: Omit<NonNullable<SkillDef<Values>['vfx']>, 'windup' | 'isSudden'>;
};

/**
 * What a monster does all the time. Nothing warns of it, so some of it always hits, and none of it hurts much.
 * Whatever hurts a lot, and all that bosses and elite modifiers do, is a `defineMonsterSkill` with a warning.
 */
export const defineBasicAttack = <Values extends SkillValues>(
    def: BasicAttackDef<Values>,
): SkillDef<Values> => {
    if (def.windup > LONGEST_BASIC_WINDUP)
        throw new Error(`A basic attack winds up for ${LONGEST_BASIC_WINDUP} s at most`);
    return { ...def, vfx: { ...def.vfx, isSudden: true } };
};

/** How fast one walks while using most skills, as a share of the usual. Those that root one more say so themselves. */
export const CAST_PACE = 0.5;

export const toRadians = (value: number) => (value * Math.PI) / 180;
