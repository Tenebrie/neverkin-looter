import { definePageCommand } from './pageCommand.ts';

export interface HitsSwitch {
    readonly isOn: boolean;
    toggle(): void;
}

/** `getPanel` is asked when it runs, as the terminal is there first. */
export const createHitsCommand = (getPanel: () => HitsSwitch) =>
    definePageCommand({
        name: 'hits',
        help: 'Shows or hides sliders for what hits feel like',
        details: [
            'For light and heavy attacks. They take effect at once, and stay after a reload',
            'As before and New switch between how hits were and what you set, to compare the two',
            'Copy gives all of them as lines for the terminal, to send or to paste again',
            'Those that say “For everyone in this world” change it for all players. The rest is what you see, and nobody else',
        ],
        examples: ['hits', 'gym', 'tune hits.heavy'],
        args: {},
        run() {
            const panel = getPanel();
            panel.toggle();
            return panel.isOn ? 'Shows the sliders for hits' : 'Hides the sliders for hits';
        },
    });
