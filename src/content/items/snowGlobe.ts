import { listReplacements } from '../../sim/api.ts';
import { defineMemento } from '../defineMemento.ts';

export const snowGlobe = defineMemento(
    {
        name: 'Snow Globe',
        icon: 'M12 1 A9 9 0 0 0 6 16.5 L18 16.5 A9 9 0 0 0 12 1 Z M5 18 L19 18 L21 22 L3 22 Z M12 5 L15 12 L9 12 Z',
        effect: 'Replaces a prefix of your choice with another prefix, or a suffix with another suffix.',
        flavor: 'Shake it, and something settles. It is never what was there before.',
        image: {
            alt: 'A snow globe: a round clear glass ball on a thick dark red wooden base. Inside, a tiny lighthouse on a rock stands in swirling white snow, with a teal glow.',
            style: 'facetedFantasy',
            seed: 3,
            size: 512,
        },
    },
    { picks: 'affix', worth: 40, drop: 1, dropsFrom: 4, sound: 'shake', plan: listReplacements },
);
