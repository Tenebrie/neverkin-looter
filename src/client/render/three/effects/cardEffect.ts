import { rgb } from '../instances.ts';
import type { FlyingEffect } from '../effects.ts';
import { getBodyLeft, getLightLeft } from '../flightEnds.ts';
import type { StarTrails } from '../starTrails.ts';
import { getBow } from '../starTrails.ts';
import type { Stage } from '../stage.ts';
import { easeOut, TAU } from '../stage.ts';

/** The longest part of the time a card spends flying, before it hovers where it landed. */
const FLIGHT = 0.5;
const HOVER = 0.75;

/** A card that spins through the air, then hovers over its spot until it goes off. */
export function createCard(stage: Stage, layStars: StarTrails): FlyingEffect {
    return ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const drawStars = layStars({ theme, seed });

        return ({ part: progress, ended }, effect, seconds) => {
            const { position, origin = position } = effect;
            const flown = Math.min(1, progress / FLIGHT);
            const waited = Math.max(0, (progress - FLIGHT) / (1 - FLIGHT));
            const part = easeOut(flown);
            const way = { x: position.x - origin.x, y: position.y - origin.y };
            // Further aside the further it flies.
            const aside = getBow(part, seed) * 0.35;
            const x = origin.x + way.x * part - way.y * aside;
            const z = origin.y + way.y * part + way.x * aside;
            const height = 1 + (HOVER - 1) * part + Math.sin(part * Math.PI) * 1.1;
            // Flat like a thrown card, then upright.
            const tip = (1 - waited) * -1.3 - 0.35;
            const spin = flown < 1 ? stage.clock * 22 + seed : seed + waited * TAU;
            const size = (0.85 + waited * 0.25) * getBodyLeft(ended);
            const brightness = 1 + waited ** 3 * 2.5;
            const turn = flown < 1 ? ([tip, 0, spin, 1.2] as const) : ([tip, spin, 0, 1] as const);
            if (size > 0)
                stage.cards.add(
                    [x, height, z, size],
                    [turn[0], turn[1], turn[2], turn[3] * brightness],
                    hot,
                    main,
                );
            stage.glows.add(
                [x, height, z, 0.8 + waited * 0.5],
                rgb(theme.main, (0.35 + waited) * getLightLeft(ended)),
            );

            drawStars(flown < 1 && !ended ? [x, height, z] : undefined, seconds);
        };
    };
}
