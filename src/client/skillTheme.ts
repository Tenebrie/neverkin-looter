import type { Content, SkillDef } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import type { Theme } from '../sim/theme.ts';
import type { ActorIdentity } from '../sim/world.ts';

const PLAIN: Theme = { hot: 0xffffff, main: 0xffffff, deep: 0xffffff };

/** The colours of a skill on someone's buttons: its own, or else those of their class. */
export const getSkillTheme = (
    content: Content,
    user: ActorIdentity,
    { theme }: Pick<SkillDef, 'theme'>,
): Theme => theme ?? getActorDef(content, user).theme ?? PLAIN;
