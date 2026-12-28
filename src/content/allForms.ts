import type { FormDef } from '../sim/api.ts';
import { honse } from './items/honseMask/honseForm.ts';

/** Everything that players can turn into, see `src/sim/forms.ts`. */
export const forms: Readonly<Record<FormName, FormDef>> = { honse };

/** Written out, as items name them, and forms are made of what items are. */
export type FormName = 'honse';
