import { DAMAGE_TYPES } from '../../sim/stats.ts';
import { isSet, oneOf } from '../../terminal/argumentTypes.ts';
import { optional } from '../../terminal/defineCommand.ts';
import type { ShownElement } from '../shownElement.ts';
import { shownElement } from '../shownElement.ts';
import { definePageCommand } from './pageCommand.ts';

const SHOWN: readonly ShownElement[] = [...DAMAGE_TYPES, 'all'];

export const elementCommand = definePageCommand({
    name: 'element',
    help: 'Shows what players do as if it were all of one damage type, to look at its effects',
    details: [
        'Only the picture changes, not the damage. Skills with a type or colours of their own keep them.',
        'With all, the shots of a fan are of every type, from left to right. --stop ends it.',
    ],
    examples: ['element force', 'element all', 'element --stop'],
    args: { type: optional(oneOf('type', () => SHOWN.map((value) => ({ value })))) },
    flags: { stop: isSet },
    run(_context, { type: wanted, stop = false }) {
        const type = stop ? undefined : SHOWN.find((one) => one === wanted);
        shownElement.show(type);
        return type ? `Shows everything as ${type}` : 'Shows everything as what it is';
    },
});
