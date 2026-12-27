import * as THREE from 'three/webgpu';
import { cos, float, mix, mx_noise_float, sin, uv, vec3 } from 'three/tsl';
import type { Theme } from '../renderer.ts';
import { createBillboard } from './billboard.ts';
import { ramp } from './colorRamp.ts';
import type { Four } from './instances.ts';
import { createFour, createGlowingMaterial, createLayer, four, rgb, setFour } from './instances.ts';
import type { Stage } from './stage.ts';
import { between, createStream } from './stage.ts';
import type { TrailSpot } from './trailRibbons.ts';
import { createTrailRibbons } from './trailRibbons.ts';

interface Star {
    at: readonly [number, number, number];
    born: number;
    life: number;
    size: number;
    turn: number;
    color: Four;
}

/** Stars that something leaves behind every second. */
const STARS = 38;
/** How far apart the two threads are wound that are left by the ends of something that spins, in radians. */
const ENDS = [0, Math.PI] as const;

type Spot = readonly [number, number, number];

/**
 * Starlight, left in the air by something that spins: two fine threads around each other, white at first and then in
 * its own colour, in a haze, with small stars that light up behind it one by one and go out again.
 */
export function createStarTrails(stage: Stage) {
    const layHaze = createHaze(stage);
    const layThreads = ENDS.map((end) => createThreads(stage, end));
    const glints = stage.layer(createGlints(stage.scene));
    const [place, state] = [createFour(), createFour()];

    /**
     * Begins one. Call what it returns in every frame until all of it is gone, with where it is for as long as
     * something is laid. How far it has come follows from that. `range` is where it is spent, in metres, if it ever is.
     */
    return ({ theme, seed, range = 1e4 }: { theme: Theme; seed: number; range?: number }) => {
        const start = {
            ...{ hot: rgb(theme.hot), main: rgb(theme.main) },
            ...{ seed, range, edge: Infinity },
        };
        const layers = [layHaze(start), ...layThreads.map((lay) => lay(start))];
        const next = createStream(STARS);
        let stars: Star[] = [];
        let last: Spot | undefined;
        let flown = 0;

        return (at: Spot | undefined, seconds: number): void => {
            const from = last ?? at;
            if (at && from) flown += Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
            last = at;
            for (const draw of layers) draw(at && { at, place: flown });

            if (at && from)
                for (let i = next(seconds); i > 0; i--) {
                    // Anywhere on the way since the last frame, so that they don't come in clumps.
                    const part = Math.random();
                    const spread = () => between(-0.24, 0.24);
                    stars.push({
                        at: [
                            from[0] + (at[0] - from[0]) * part + spread(),
                            from[1] + (at[1] - from[1]) * part + spread(),
                            from[2] + (at[2] - from[2]) * part + spread(),
                        ],
                        // The first ones light up once it has passed.
                        born: stage.clock + between(0.02, 0.3),
                        life: between(0.4, 0.85),
                        size: between(0.07, 0.17),
                        turn: between(-0.3, 0.3),
                        color: rgb(theme.main, between(1.2, 2.2)),
                    });
                }
            stars = stars.filter(({ born, life }) => stage.clock < born + life);
            for (const {
                at: [x, y, z],
                born,
                life,
                size,
                turn,
                color,
            } of stars) {
                const aged = (stage.clock - born) / life;
                if (aged <= 0) continue;
                const light = Math.sin(aged * Math.PI) ** 2;
                glints.add(
                    setFour(place, x, y + aged * 0.12, z, size * (0.6 + 0.4 * light)),
                    setFour(state, turn, light, 0, 0),
                    color,
                );
            }
        };
    };
}

export type StarTrails = ReturnType<typeof createStarTrails>;

/** How something laid calms down: quickly at first, and then ever more slowly. From 0 to 1. */
const settle = ({ age }: TrailSpot) => age.mul(-4).exp().oneMinus();

/** A soft glow along the way, which spreads and thins out. */
const createHaze = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.75, uneven: 0.35, patches: 0.8, corners: 32, turns: false },
        half: (spot) => settle(spot).mul(0.2).add(0.16),
        drift: () => vec3(0),
        paint({ place, age, aged, seed, side }) {
            const left = aged.oneMinus();
            const cloud = mx_noise_float(
                vec3(place.mul(1.1), side.mul(1.2).add(seed), age.mul(1.2)),
            )
                .mul(0.55)
                .add(0.75)
                .clamp(0, 1);
            // Gone well before the edge of the ribbon, so that there is none to see.
            const soft = side
                .mul(side)
                .mul(-4.5)
                .exp()
                .mul(ramp(1, 0.6, side.abs()));
            const light = soft.mul(cloud).mul(left.max(0).pow(1.8)).mul(0.42);
            return { color: four('main').xyz.mul(light), opacity: light.mul(0.12) };
        },
    });

/**
 * One of two threads that wind around the way. They come off the ends of what spins, close to it, and open up into
 * wide, slow curves.
 */
const createThreads = (stage: Stage, end: number) =>
    createTrailRibbons(stage, {
        ...{ life: 0.95, uneven: 0.3, patches: 0.7, corners: 64, turns: true },
        half: ({ aged }) => aged.oneMinus().max(0).pow(0.7).mul(0.05).add(0.012),
        drift(spot) {
            const { place, age, seed } = spot;
            const angle = place.mul(1.5).add(seed).add(end).add(age.mul(1.1));
            const out = settle(spot).mul(0.17).add(0.13);
            const stray = mx_noise_float(vec3(place.mul(0.6), seed.add(end), age.mul(0.7)))
                .mul(age)
                .mul(0.3);
            // A circle that lies flat, which looks the same whichever way it flies.
            return vec3(
                cos(angle).mul(out),
                sin(angle).mul(out).mul(0.6).add(stray),
                sin(angle).mul(out),
            );
        },
        paint({ aged, side }) {
            const left = aged.oneMinus();
            const away = side.mul(side);
            const line = away
                .mul(-7)
                .exp()
                .mul(ramp(1, 0.7, side.abs()));
            const core = away.mul(-30).exp();
            // White at first, then its own colour, and then nothing.
            const heat = left.max(0).pow(3);
            const color = mix(four('main').xyz.mul(1.3), four('hot').xyz.mul(2.2), heat.mul(core));
            const light = line.mul(left.max(0).pow(1.3));
            return { color: color.mul(light), opacity: light.mul(0.25) };
        },
    });

/** Small stars with four rays. `place` is the middle and size, and `state` how far it is turned and how bright it is. */
function createGlints(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createGlowingMaterial();
    material.vertexNode = createBillboard(place, state.x);
    const point = uv().mul(2).sub(1).abs();
    const far = point.length();
    // Bright along both axes, and thinner the further out.
    const rays = float(0.012)
        .div(point.x.mul(point.y).add(0.012))
        .mul(ramp(1, 0.05, far).max(0).pow(2));
    const core = far.mul(far).mul(-60).exp();
    const light = rays.mul(0.8).add(core.mul(1.6)).mul(state.y);
    material.colorNode = mix(four('main').xyz, vec3(2), core.mul(0.8)).mul(light);
    const quad = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, quad, material, ['place', 'state', 'main'], 1024);
    layer.mesh.renderOrder = 6;
    return layer;
}

/** How far aside something flies on its way, for a slight bow that ends where it aims. `part` is from 0 to 1. */
export function getBow(part: number, seed: number): number {
    // As often far as near, so that many of them fan out.
    const side = ((seed * 7.3) % 1) * 2 - 1;
    return Math.sin(Math.min(1, Math.max(0, part)) * Math.PI) * side * 0.6;
}
