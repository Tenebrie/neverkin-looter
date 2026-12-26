import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Looks } from '../looks/allLooks.ts';
import { getLook } from '../looks/allLooks.ts';
import type { Flying } from '../looks/elementLook.ts';
import type { Stage } from '../stage.ts';
import { between, TAU } from '../stage.ts';

const STONE = [0x54506a, 0x6a6088, 0x7a7484] as const;
const DIRT = [0x5a4632, 0x6e573e, 0x3f3226] as const;
const DUST = 0x8a8098;
/** Seconds that the wave takes to the edge. */
const WAVE_SECONDS = 0.7;
/** How hard what bursts out is pulled back down, in metres per second twice. */
const PULL = 17;
/** Seconds in which something that lands is gone. */
const FADING = 0.12;

const pick = <Value>(values: readonly [Value, ...Value[]]): Value =>
    values[Math.floor(Math.random() * values.length)] ?? values[0];
/** The ground, wherever it is: stone with dirt on it. */
const getGround = () => rgb(pick(Math.random() < 0.55 ? STONE : DIRT), between(0.6, 1.25));

/**
 * The floor jumps. Chunks of it fly up in a cloud of dust, and what the blow is made of bursts out in high curves, each
 * with its own trail. A blow to one side lands in the middle of its area instead.
 */
export const createSlam =
    (stage: Stage, looks: Looks): Effect =>
    (blow, { seed, share }) => {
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

        // A few large pieces that hardly get off the ground, and small ones that do.
        stage.burst('shards', Math.ceil(9 * share), effect, {
            speed: [1.5, 4.5],
            up: [4, 8],
            color: getGround,
            life: [1.1, 1.6],
            size: [0.2, 0.36],
            from: radius * 0.6,
            drag: 0.4,
            gravity: 24,
        });
        stage.burst('shards', Math.ceil(38 * share), effect, {
            speed: [3, 9],
            up: [4, 12],
            color: getGround,
            life: [0.7, 1.4],
            size: [0.05, 0.16],
            from: radius * 0.8,
            drag: 0.7,
            gravity: 26,
        });
        // Dust that rolls away along the ground, and some that hangs where it was hit.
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
        stage.burst('smoke', Math.ceil(7 * share), effect, {
            speed: [0.2, 1],
            up: [0.6, 1.8],
            color: () => rgb(DUST, between(0.2, 0.4)),
            life: [0.9, 1.6],
            size: [0.6, 1.2],
            from: radius * 0.4,
            drag: 2,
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

        const count = Math.max(2, Math.round((4 + radius * 1.4) * share));
        const start = { theme, share: share * 0.6, edge: Infinity, range: 1e4 };
        const flights = Array.from({ length: count }, (_, index) => {
            const own = { ...start, seed: seed + index * 2.3 };
            const parts = [look.body(own), look.coating(own)];
            const up = between(6, 10);
            const takes = (2 * up) / PULL;
            const reach = radius * between(0.8, 1.4);
            return {
                yaw: seed + ((index + between(-0.35, 0.35)) / count) * TAU,
                ...{ up, takes, fast: reach / takes, flown: 0, last: 0 },
                drawTrail: look.trail(own),
                parts,
            };
        });

        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        let age = 0;
        return (_, seconds) => {
            age += seconds;
            for (const flight of flights) {
                const { yaw, up, takes, fast } = flight;
                const time = Math.min(age, takes);
                const rise = up - PULL * time;
                flight.flown += Math.hypot(fast, rise) * (time - flight.last);
                flight.last = time;
                const away = 0.25 + fast * time;
                const left = age < takes ? 1 : Math.max(0, 1 - (age - takes) / FADING);
                const flying: Flying = {
                    at: [
                        x + Math.cos(yaw) * away,
                        0.15 + up * time - (PULL * time * time) / 2,
                        y + Math.sin(yaw) * away,
                    ],
                    ...{ yaw, pitch: Math.atan2(rise, fast), length: 0.8, thick: 0.12 },
                    flown: flight.flown,
                    shown: Math.min(1, time / 0.06) * left,
                    isLaying: age < takes,
                };
                flight.drawTrail(flying, age < takes ? seconds : 0);
                if (flying.shown > 0) for (const draw of flight.parts) draw(flying, seconds);
            }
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
