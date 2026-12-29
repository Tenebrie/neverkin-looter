import { oneOf } from '../../terminal/argumentTypes.ts';
import { optional } from '../../terminal/defineCommand.ts';
import { HIT_WEIGHT } from '../bindings.ts';
import { definePageCommand } from './pageCommand.ts';

export interface HitsSwitch {
    readonly isOn: boolean;
    toggle(): void;
    /** Goes between hits as they are today and the heavier ones on trial. Returns whether those are on now. */
    swapWeight(): boolean;
}

/** What to say once that has changed. */
export const describeWeight = (isHeavier: boolean): string =>
    isHeavier ? 'Hits: heavier' : 'Hits: as today';

/** `getPanel` is asked when it runs, as the terminal is there first. */
export const createHitsCommand = (getPanel: () => HitsSwitch) =>
    definePageCommand({
        name: 'hits',
        help: 'Shows or hides sliders for what hits feel like',
        details: [
            'For light and heavy attacks. They take effect at once, and stay after a reload',
            'As before and New switch between how hits were and what you set, to compare the two',
            `swap, or ${HIT_WEIGHT.label} in a fight, goes between hits as today and the heavier ones on trial`,
            'Copy gives all of them as lines for the terminal, to send or to paste again',
            'Those that say “For everyone in this world” change it for all players. The rest is what you see, and nobody else',
        ],
        examples: ['hits', 'hits swap', 'gym', 'tune hits.heavy'],
        args: {
            what: optional(oneOf('what', () => [{ value: 'swap', note: 'as today, or heavier' }])),
        },
        run(_context, { what }) {
            const panel = getPanel();
            if (what) return describeWeight(panel.swapWeight());
            panel.toggle();
            return panel.isOn ? 'Shows the sliders for hits' : 'Hides the sliders for hits';
        },
    });
