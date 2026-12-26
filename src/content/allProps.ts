import type { PropDef } from '../sim/api.ts';
import { slackwaterProps } from './slackwaterProps.ts';
import { harbourProps } from './places/drownedHarbour.ts';
import { wetfieldProps } from './places/wetfield.ts';

/** Static scenery. Some of it is in the way, and the rest is only pretty. */
export const props = {
    ...harbourProps,
    ...wetfieldProps,
    ...slackwaterProps,
} satisfies Record<string, PropDef>;
