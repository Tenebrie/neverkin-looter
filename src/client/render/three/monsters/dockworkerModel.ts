import type { PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createCapsule } from '../actorModels.ts';

/** A placeholder until the dockworker with the hook is made. */
export const createDockworker: CreateShape<PlainActorModel> = (...given) => createCapsule(...given);
