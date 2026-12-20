import type { Content } from '../sim/api.ts';
import { actors } from './actors/index.ts';
import { objects } from './objects.ts';
import { rift } from './rift.ts';
import { skills } from './skills/index.ts';
import { town } from './town.ts';

export const content = { room: town, actors, skills, objects, rift } satisfies Content;
