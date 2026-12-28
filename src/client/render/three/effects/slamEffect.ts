import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import { touchGround } from '../looks/groundLook.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';
import { getAreaWeight, getForce } from '../strikeWeights.ts';
import { scatterPieces } from './scatteredPieces.ts';

const STONE = [0x54506a, 0x6a6088, 0x7a7484] as const;
const DIRT = [0x5a4632, 0x6e573e, 0x3f3226] as const;
const DUST = 0x8a8098;
/** Seconds that the wave takes to the edge. */
const WAVE_SECONDS = 0.7;

const pick = <Value>(values: readonly [Value, ...Value[]]): Value =>
    values[Math.floor(Math.random() * values.length)] ?? values[0];
/** The ground, wherever it is: stone with dirt on it. */
const getGround = () => rgb(pick(Math.random() < 0.55 ? STONE : DIRT), between(0.6, 1.25));

/**
 * The floor jumps. Chunks of it fly up in a cloud of dust, and what the blow is made of bursts out and fizzles out in
 * the air. A blow to one side lands in the middle of its area instead.
 */
export const createSlam =
    (stage: Stage, looks: Looks): Effect =>
    (blow, { seed, share, scale }) => {
        const isAhead = blow.arc < TAU - 0.01;
        const out = isAhead ? blow.radius * 0.55 : 0;
        const effect = {
            ...blow,
            radius: isAhead ? blow.radius * 0.5 : blow.radius,
            position: {
                x: blow.position.x + Math.cos(blow.facing) * out,
                y: blow.position.y + Math.sin(blow.facing) * out,
            },
        };
        const { position, radius, theme } = effect;
        const { x, y } = position;
        const look = getLook(looks, effect.look);
        // What a weak one hardly breaks doesn't fly about either.
        const torn = share * (0.3 + 0.7 * getForce(blow.strength ?? 1));

        // A few large pieces that hardly get off the ground, and small ones that do.
        stage.burst('shards', Math.round(9 * torn - 1.5 * share), effect, {
            speed: [1.5, 4.5],
            up: [4, 8],
            color: getGround,
            life: [1.1, 1.6],
            size: [0.2, 0.36],
            from: radius * 0.6,
            drag: 0.4,
            gravity: 24,
        });
        stage.burst('shards', Math.ceil(38 * torn), effect, {
            speed: [3, 9],
            up: [4, 12],
            color: getGround,
            life: [0.7, 1.4],
            size: [0.05, 0.16],
            from: radius * 0.8,
            drag: 0.7,
            gravity: 26,
        });
        // Dust that rolls away along the ground, and some that hangs where it was hit and settles.
        stage.burst('smoke', Math.ceil(20 * share), effect, {
            speed: [3, 7],
            up: [0.1, 0.8],
            color: () => rgb(pick([DUST, ...DIRT]), between(0.25, 0.5)),
            life: [0.6, 1.3],
            size: [0.45, 1],
            from: radius * 0.9,
            height: 0.2,
            drag: 3,
        });
        stage.burst('smoke', Math.ceil(9 * share), effect, {
            speed: [0.2, 1],
            up: [0.6, 1.8],
            color: () => rgb(DUST, between(0.2, 0.4)),
            life: [1.1, 2.4],
            size: [0.6, 1.2],
            from: radius * 0.45,
            drag: 2,
            // It settles again.
            gravity: 0.7,
        });
        stage.burst((one) => look.spark(theme, one), Math.ceil(45 * share), effect, {
            speed: [6, 18],
            up: [1, 6],
            color: () => rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(2, 5)),
            life: [0.2, 0.6],
            size: [0.04, 0.08],
            drag: 3,
            gravity: 14,
            stretch: 0.04,
        });
        stage.flash(effect, 160, 0.4, 14);
        stage.shake(effect, isAhead ? 0.3 : 0.5);
        stage.wave(effect, radius * 1.5);

        const ground = touchGround(stage, looks, effect);
        const weight = getAreaWeight(radius) * scale;
        ground.leave('slam', { x, y, radius: radius * 1.15, angle: blow.facing, weight, seed });
        const drawFlare = ground.flare(x, y, radius * 1.8, weight);

        const drawPieces = scatterPieces(look, effect, {
            height: 0.3,
            count: Math.max(4, Math.round((12 + radius * 5) * share)),
            reach: [radius * 0.6, radius * 1.4],
            pitch: [0.15, 1.25],
            ...{ seed, share: share * 0.35 },
        });

        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        let age = 0;
        return (_, seconds) => {
            age += seconds;
            drawPieces(seconds);
            drawFlare(seconds);
            const progress = age / WAVE_SECONDS;
            if (progress >= 1) return;
            // Only a hint, so that it doesn't outshine what bursts out.
            stage.rings.add([x, y, radius * 1.1, 0], [progress, seed, 0.6, 0], hot, main);
            stage.glows.add(
                [x, 0.6, y, radius * (1 - progress)],
                rgb(theme.main, (1 - progress) ** 3),
            );
        };
    };
