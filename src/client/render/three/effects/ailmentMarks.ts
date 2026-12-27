import type { Effect } from '../effects.ts';
import { createIceBlocks } from '../iceBlocks.ts';
import { createFour, rgb, setFour } from '../instances.ts';
import { createFlameTongues } from '../looks/fireLook.ts';
import { followPresence } from '../markPresence.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

// What comes off whoever burns or freezes. What lies on the body itself is in `bodyCoats.ts`. Up to 40 enemies have
// these at once, for seconds, so each is calm and made of little.

/** Breath that sinks from whoever is cold, and lies about their feet. */
const sinkMist = (
    stage: Stage,
    [x, y, z]: readonly [number, number, number],
    size: number,
    strength: number,
) =>
    stage.particles.emit('smoke', {
        position: [x, y, z],
        velocity: [between(-0.15, 0.15), between(-0.35, -0.15), between(-0.15, 0.15)],
        life: between(1, 1.6),
        size: size * between(0.8, 1.2),
        color: [0.1 * strength, 0.16 * strength, 0.21 * strength, 0],
        drag: 1,
    });

/** A breath of cold around whoever is chilled, and a glint now and then. */
export const createFrost =
    (stage: Stage): Effect =>
    ({ theme }) => {
        const follow = followPresence(stage);
        const breath = createStream(2.4);
        const glints = createStream(5);
        return (effect, seconds) => {
            const { radius, height = 1 } = effect;
            const { x, y } = effect.position;
            const { much, shown } = follow(effect, seconds);
            const cold = (0.25 + 0.75 * much) * shown;
            const pick = (up: readonly [number, number]) => {
                const angle = Math.random() * TAU;
                const out = radius * between(0.75, 1.1);
                return [
                    x + Math.cos(angle) * out,
                    height * between(...up),
                    y + Math.sin(angle) * out,
                ] as const;
            };
            for (let i = breath(seconds * cold); i > 0; i--)
                sinkMist(stage, pick([0.15, 0.6]), 0.2 + radius * 0.35, cold);
            for (let i = glints(seconds * cold); i > 0; i--)
                stage.particles.emit('sparks', {
                    position: pick([0.2, 1]),
                    velocity: [0, between(-0.25, -0.05), 0],
                    life: between(0.5, 1),
                    size: between(0.012, 0.022),
                    color: rgb(theme.hot, between(1.5, 3.5)),
                });
        };
    };

/** Seconds for the ice to close. */
const FREEZE_SECONDS = 0.2;

/** A block of clear ice around whoever is frozen, which breaks into pieces when it ends. */
export function createIce(stage: Stage): Effect {
    const blocks = stage.layer(createIceBlocks(stage.scene));
    return ({ theme }, { seed }) => {
        const [hot, main, deep] = [rgb(theme.hot), rgb(theme.main), rgb(theme.deep)];
        const follow = followPresence(stage);
        const start = stage.clock;
        return (effect, seconds) => {
            const { radius, height = 1, left = 1 } = effect;
            const { x, y } = effect.position;
            const { isGoing } = follow(effect, seconds);
            const grown = Math.min(1, (stage.clock - start) / FREEZE_SECONDS);
            const wide = radius * 1.3 + 0.12;
            blocks.add(
                [x, 0, y, wide],
                [height * 0.94, seed, 1 - (1 - grown) ** 2, 1 - left],
                ...[hot, main, deep],
            );
            if (!isGoing) return;
            const middle = { position: effect.position, facing: 0 };
            stage.burst('sparks', 14, middle, {
                speed: [0.5, 2.6],
                up: [0.2, 2],
                color: () => rgb(theme.hot, between(1.5, 4)),
                life: [0.4, 0.9],
                size: [0.012, 0.026],
                from: wide,
                height: height * 0.5,
                drag: 3,
                gravity: 2,
            });
            for (let i = 0; i < 4; i++) {
                const angle = seed + (i / 4) * TAU;
                sinkMist(
                    stage,
                    [
                        x + Math.cos(angle) * radius,
                        height * between(0.2, 0.7),
                        y + Math.sin(angle) * radius,
                    ],
                    0.3 + radius * 0.5,
                    1.1,
                );
            }
        };
    };
}

interface Tongue {
    born: number;
    life: number;
    /** Where its root is on the body. */
    angle: number;
    out: number;
    up: number;
    tall: number;
    seed: number;
}

/** How many flames there are on whoever hardly burns, and on whoever burns as much as anyone can. */
const TONGUES = { few: 4, many: 8 };
const TONGUE_SECONDS = { low: 0.75, high: 1.2 };
/** Seconds that the tips of flames are behind the body as it moves. */
const LAG = 0.14;
/** How fast the flames flicker, next to those of a projectile. */
const PACE = 0.55;

/** Flames that lick up around whoever burns, from the ground up, with a few embers. They go out in smoke. */
export function createFlames(stage: Stage): Effect {
    const flames = stage.layer(createFlameTongues(stage.scene));
    return ({ theme, position: begins }, { seed }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const follow = followPresence(stage);
        const embers = createStream(5);
        const smoke = createStream(1.4);
        const kindle = createStream(
            TONGUES.many / ((TONGUE_SECONDS.low + TONGUE_SECONDS.high) / 2),
        );
        const behind = { ...begins };
        const [foot, tip, state] = [createFour(), createFour(), createFour()];
        let tongues: Tongue[] = [];
        const light = (radius: number, height: number, isBegun: boolean): Tongue => {
            const life = between(TONGUE_SECONDS.low, TONGUE_SECONDS.high);
            return {
                born: stage.clock - (isBegun ? Math.random() * life * 0.5 : 0),
                life,
                angle: Math.random() * TAU,
                out: radius * between(0.75, 1.05),
                // Any lower, and the ground would cut them off in a straight line.
                up: 0.14 + height * between(0, 0.45) ** 1.3,
                tall: height ** 0.8 * between(0.42, 0.72),
                seed: Math.random() * 50,
            };
        };
        const puff = (x: number, up: number, z: number, size: number) =>
            stage.particles.emit('smoke', {
                position: [x, up, z],
                velocity: [between(-0.15, 0.15), between(0.5, 0.9), between(-0.15, 0.15)],
                life: between(0.9, 1.5),
                size: size * between(0.8, 1.2),
                color: [0.03, 0.025, 0.023, 0],
                swirl: 0.25,
            });
        return (effect, seconds) => {
            const { radius, height = 1, left } = effect;
            const { x, y } = effect.position;
            const { much, shown, isGoing } = follow(effect, seconds);
            const now = stage.clock;
            const follows = 1 - Math.exp(-seconds / LAG);
            behind.x += (x - behind.x) * follows;
            behind.y += (y - behind.y) * follows;
            const heat = (TONGUES.few + (TONGUES.many - TONGUES.few) * much) / TONGUES.many;
            if (left === undefined) {
                if (tongues.length === 0)
                    for (let i = 0; i < TONGUES.few; i++) tongues.push(light(radius, height, true));
                for (let i = kindle(seconds * heat); i > 0; i--)
                    tongues.push(light(radius, height, false));
            }
            tongues = tongues.filter(({ born, life }) => now - born < life);
            const size = 0.75 + 0.35 * much;
            for (const { born, life, angle, out, up, tall, seed: own } of tongues) {
                const aged = (now - born) / life;
                // It swells, stretches, and leaves its root behind in the end.
                const full = Math.sin(aged ** 0.7 * Math.PI) ** 0.7 * shown;
                const root = up + tall * 0.55 * aged ** 2;
                const [rx, rz] = [x + Math.cos(angle) * out, y + Math.sin(angle) * out];
                const reach = tall * size * (0.35 + 0.65 * Math.min(1, aged * 2));
                flames.add(
                    setFour(foot, rx, root, rz, own),
                    setFour(
                        tip,
                        rx + (behind.x - x) * 1.4 - Math.cos(angle) * out * 0.35,
                        root + reach,
                        rz + (behind.y - y) * 1.4 - Math.sin(angle) * out * 0.35,
                        (0.12 + radius * 0.17) * size * full,
                    ),
                    setFour(state, now * PACE + seed, 0.85 * full, 0.45, 0),
                    ...[hot, main],
                );
            }
            stage.glows.add(
                [x, height * 0.35, y, radius * 1.5 + 0.4],
                rgb(theme.main, 0.22 * heat * shown),
            );
            const around = (part: number) => {
                const angle = Math.random() * TAU;
                return [
                    x + Math.cos(angle) * radius * part,
                    y + Math.sin(angle) * radius * part,
                ] as const;
            };
            for (let i = embers(seconds * heat * shown); i > 0; i--) {
                const [ex, ez] = around(0.8);
                stage.particles.emit('sparks', {
                    position: [ex, height * between(0.3, 0.9), ez],
                    velocity: [between(-0.25, 0.25), between(0.5, 1.2), between(-0.25, 0.25)],
                    life: between(0.7, 1.3),
                    size: between(0.016, 0.03),
                    color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.2)),
                    ...{ drag: 1, gravity: -0.5, swirl: 0.5 },
                });
            }
            for (let i = smoke(seconds * heat * shown); i > 0; i--) {
                const [sx, sz] = around(0.4);
                puff(sx, height * between(0.95, 1.15), sz, 0.16 + radius * 0.2);
            }
            if (isGoing)
                for (let i = 0; i < 5; i++) {
                    const [sx, sz] = around(0.8);
                    puff(sx, height * between(0.3, 1), sz, 0.24 + radius * 0.3);
                }
        };
    };
}
