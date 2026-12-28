import { rgb } from '../instances.ts';
import type { Effect, FlyingEffect } from '../effects.ts';
import { getBodyLeft, getEmission, getLightLeft } from '../flightEnds.ts';
import type { StarTrails } from '../starTrails.ts';
import { getBow } from '../starTrails.ts';
import type { Stage } from '../stage.ts';
import { easeOut, TAU } from '../stage.ts';

/** A card thrown flat from her hand, straight ahead to the end of its range. */
export function createThrownCard(stage: Stage, layStars: StarTrails): FlyingEffect {
    return ({ theme, radius: range }, { seed, getLevel }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const drawStars = layStars({ theme, seed, range: range - 0.4 });
        return ({ part, ended }, { position, facing, radius }, seconds) => {
            const far = 0.4 + (radius - 0.4) * part;
            // Only a little, as one aims with a certain card of a fan, and it hits what is straight ahead.
            const aside = getBow(part, seed) * 0.25;
            const x = position.x + Math.cos(facing) * far - Math.sin(facing) * aside;
            const z = position.y + Math.sin(facing) * far + Math.cos(facing) * aside;
            const level = getLevel(far, 1.05);
            const size = 0.75 * getBodyLeft(ended);
            if (size > 0)
                stage.cards.add(
                    [x, level, z, size],
                    [-1.35, 0, stage.clock * 26 + seed, 1.8],
                    hot,
                    main,
                );
            const light = getLightLeft(ended);
            if (light > 0) stage.glows.add([x, level, z, 0.75], rgb(theme.main, 0.45 * light));
            drawStars(getEmission(ended) > 0 ? [x, level, z] : undefined, seconds);
        };
    };
}

/** As many as can circle someone, which is a full hand. */
const RING = 5;

/** Cards standing in a ring around whoever built a house of them. */
export function createCardRing(stage: Stage): Effect {
    return ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ position: { x, y }, radius, height = 1, progress }) => {
            const count = Math.round(progress * RING);
            const out = radius + 0.55;
            for (let i = 0; i < count; i++) {
                const angle = stage.clock * 1.5 + seed + (i / count) * TAU;
                const at = height * 0.52 + Math.sin(stage.clock * 2 + i * 1.7) * 0.05;
                stage.cards.add(
                    [x + Math.cos(angle) * out, at, y + Math.sin(angle) * out, 0.62],
                    [-0.12, Math.PI / 2 - angle, 0, 1.1],
                    hot,
                    main,
                );
            }
        };
    };
}

/** More than these would only hide each other. */
const MOST_STUCK = 4;

/** Cards stuck in whoever is judged, all around their body. */
export function createStuckCards(stage: Stage): Effect {
    return ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ position: { x, y }, radius, height = 1, progress }) => {
            const count = Math.round(progress * MOST_STUCK);
            for (let i = 0; i < count; i++) {
                const angle = seed + i * 2.4;
                const at = height * (0.4 + 0.45 * ((seed * 7 + i * 0.37) % 1));
                stage.cards.add(
                    [x + Math.cos(angle) * radius, at, y + Math.sin(angle) * radius, 0.42],
                    [-0.5, -angle, seed + i, 1.3],
                    hot,
                    main,
                );
            }
        };
    };
}

/** A card on the ground, for its owner to pick up. Its light goes out before it does. */
export function createLyingCard(stage: Stage): Effect {
    return ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ position: { x, y }, progress }) => {
            const left = Math.min(1, (1 - progress) * 5);
            const shine = 0.75 + 0.25 * Math.sin(stage.clock * 3 + seed);
            stage.cards.add(
                [x, 0.16, y, 0.95],
                [-Math.PI / 2 + 0.12, 0, seed, (1 + 0.6 * shine) * left],
                hot,
                main,
            );
            stage.glows.add([x, 0.25, y, 1.3], rgb(theme.main, 0.55 * shine * left));
        };
    };
}

/** A card that jumps from the ground back into her hand. */
export function createCardHome(stage: Stage): Effect {
    return ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        return ({ position, origin = position, progress }) => {
            const part = easeOut(progress);
            const x = origin.x + (position.x - origin.x) * part;
            const z = origin.y + (position.y - origin.y) * part;
            const at = 0.16 + part * 1.1;
            const size = 0.95 - 0.5 * part;
            stage.cards.add([x, at, z, size], [-1.3 + part, part * TAU + seed, 0, 2], hot, main);
            stage.glows.add([x, at, z, size], rgb(theme.main, 0.6));
        };
    };
}
