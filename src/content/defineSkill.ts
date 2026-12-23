import type { SkillDef, SkillValues } from '../sim/api.ts';
import type { WeaponTag } from './weaponKinds.ts';

/** What the skill bar needs, on top of the rules. */
type PlayerSkillDef<Values extends SkillValues> = SkillDef<Values> &
    Required<Pick<SkillDef<Values>, 'name' | 'description' | 'icon' | 'theme' | 'vfx'>> & {
        needs?: WeaponTag;
    };

/**
 * Defines a skill. `execute` and `description` know the names in `values`. It follows the mouse until
 * it takes effect, as anything else feels like it ignores the player.
 */
export const definePlayerSkill = <Values extends SkillValues>(
    def: PlayerSkillDef<Values>,
): PlayerSkillDef<Values> => ({ followsAim: true, ...def });

/** The same for skills that nobody sees in a skill bar. */
export const defineMonsterSkill = <Values extends SkillValues>(def: SkillDef<Values>) => def;

export const toRadians = (value: number) => (value * Math.PI) / 180;
