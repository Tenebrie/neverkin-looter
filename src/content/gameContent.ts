import type { Content } from '../sim/api.ts';
import { actors } from './allActors.ts';
import { objects } from './allObjects.ts';
import { rift } from './riftContent.ts';
import { skills } from './allSkills.ts';
import { town } from './town.ts';

export const content = { room: town, actors, skills, objects, rift } satisfies Content;
