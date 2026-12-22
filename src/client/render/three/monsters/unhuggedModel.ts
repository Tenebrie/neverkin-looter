import type { PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createCapsule } from '../actorModels.ts';

/** A placeholder until the Unhugged has a body worth hugging. */
export const createUnhugged: CreateShape<PlainActorModel> = (...given) => createCapsule(...given);
