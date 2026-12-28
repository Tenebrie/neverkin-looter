import { hitFeel } from '../../../hitFeel.ts';
import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';
import { getAreaWeight } from '../strikeWeights.ts';
import { scatterPieces } from './scatteredPieces.ts';

/** As high as a shot flies in the end that meets nobody. */
const HEIGHT = 1.2;
/** Seconds that the light in the middle takes to go. */
const GLARE_SECONDS = 0.4;

/** Something goes off in the air: a flash, and what it is made of in all directions. The ground below only gets what comes down. */
export const createAirburst =
    (stage: Stage, looks: Looks): Effect =>
    (effect, { seed, share, scale }) => {
        const { position, radius, theme } = effect;
        const { aim, user } = effect;
        const height = (aim && stage.findLevel(aim.at, user)) ?? HEIGHT;
        const look = getLook(looks, effect.look);
        stage.burst((one) => look.spark(theme, one), Math.ceil(60 * share), effect, {
            speed: [4, 15],
            up: [-3, 7],
            color: () => rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(2, 5)),
            life: [0.2, 0.6],
            size: [0.03, 0.07],
            height,
            drag: 4,
            stretch: 0.04,
        });
        stage.burst((one) => look.fleck(theme, one), Math.ceil(14 * share), effect, {
            speed: [2, 7],
            up: [-1, 5],
            color: () => rgb(theme.main),
            life: [0.5, 1.1],
            size: [0.06, 0.14],
            height,
            drag: 2.5,
        });
        stage.flash(effect, 150 * share, 0.35, 12);
        stage.shake(effect, hitFeel.heavy.shake.value * share);
        stage.wave(effect, radius * 1.5);
        const ground = touchGround(stage, looks, effect);
        const weight = getAreaWeight(radius) * scale;
        const { x, y } = position;
        // Not as wide as if it had gone off down there.
        ground.leave('burst', { x, y, radius: radius * 0.85, angle: effect.facing, weight, seed });
        const drawFlare = ground.flare(x, y, radius * 1.9, weight);
        const drawPieces = scatterPieces(look, effect, {
            height,
            count: Math.max(5, Math.round((14 + radius * 6) * share)),
            reach: [radius * 0.6, radius * 1.3],
            pitch: [-0.45, 1.2],
            ...{ seed, share: share * 0.35 },
        });
        let age = 0;
        return (_, seconds) => {
            age += seconds;
            drawPieces(seconds);
            drawFlare(seconds);
            const left = Math.max(0, 1 - age / GLARE_SECONDS);
            if (left === 0) return;
            const at = [position.x, height, position.y] as const;
            stage.glows.add(
                [...at, radius * (0.5 + 0.6 * (1 - left))],
                rgb(theme.main, 1.5 * share * left ** 2, 1),
            );
            stage.glows.add([...at, radius * 0.45], rgb(theme.hot, 2.2 * share * left ** 4, 1));
        };
    };
