import { rgb } from '../instances.ts';
import type { Effect, FlyingEffect } from '../effects.ts';
import { getBodyLeft, getLightLeft } from '../flightEnds.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, easeOut, TAU } from '../stage.ts';

/** A card thrown flat from her hand, straight ahead to the end of its range. */
export function createThrownCard(stage: Stage): FlyingEffect {
    return ({ theme }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const sparks = createStream(60);
        return ({ part, ended }, { position, facing, radius }, seconds) => {
            const far = 0.4 + (radius - 0.4) * part;
            const x = position.x + Math.cos(facing) * far;
            const z = position.y + Math.sin(facing) * far;
            const size = 0.75 * getBodyLeft(ended);
            if (size > 0)
                stage.cards.add(
                    [x, 1.05, z, size],
                    [-1.35, 0, stage.clock * 26 + seed, 1.8],
                    hot,
                    main,
                );
            const light = getLightLeft(ended);
            if (light > 0) stage.glows.add([x, 1.05, z, 0.75], rgb(theme.main, 0.45 * light));
            for (let i = sparks(seconds); i > 0; i--) {
                stage.particles.emit('sparks', {
                    position: [x, 1.05, z],
                    velocity: [between(-0.6, 0.6), between(-0.3, 0.6), between(-0.6, 0.6)],
                    life: between(0.12, 0.3),
                    size: between(0.025, 0.05),
                    color: rgb(theme.main, between(1.2, 2.4)),
                    drag: 2,
                });
            }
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
