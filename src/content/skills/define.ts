import type { SkillDef, SkillValues } from '../../sim/api.ts';

/** What the skill bar needs, on top of the rules. */
type PlayerSkillDef<Values extends SkillValues> = SkillDef<Values> &
  Required<Pick<SkillDef<Values>, 'name' | 'description' | 'icon' | 'look'>>;

/** Defines a skill. `execute` and `description` know the names in `values`. */
export const playerSkill = <Values extends SkillValues>(def: PlayerSkillDef<Values>) => def;

/** The same for skills that nobody sees in a skill bar. */
export const monsterSkill = <Values extends SkillValues>(def: SkillDef<Values>) => def;

export const degrees = (value: number) => (value * Math.PI) / 180;
