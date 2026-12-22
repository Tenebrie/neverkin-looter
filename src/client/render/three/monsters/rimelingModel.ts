import type { PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createCapsule } from '../actorModels.ts';

/** A placeholder until the cold water with a fish in it is made. */
export const createRimeling: CreateShape<PlainActorModel> = (...given) => createCapsule(...given);
