import type { BuffDef } from '../sim/api.ts';
import { judged } from './skills/judgement.ts';
import { withered } from './skills/wither.ts';
import { tarotBuffs } from './tarotCards.ts';

export const buffs = { ...tarotBuffs, withered, judged } satisfies Record<string, BuffDef>;
