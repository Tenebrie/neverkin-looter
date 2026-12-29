import * as THREE from 'three/webgpu';
import { abs, mix, uv } from 'three/tsl';
import type { Theme } from '../../renderer.ts';
import { createBillboard } from '../billboard.ts';
import { ramp } from '../colorRamp.ts';
import {
    createFour,
    createGlowingMaterial,
    createLayer,
    createSheerMaterial,
    four,
    rgb,
    setFour,
} from '../instances.ts';
import type { Four } from '../instances.ts';
import { paintSoftStar } from '../particles.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';

type Point = readonly [number, number, number];

/** One star of it. */
export interface StarSpot {
    at: Point;
    /** Seconds until it comes out. */
    delay: number;
    /** Half as wide as it is with its rays, in metres. */
    size: number;
}

export interface Constellation {
    theme: Theme;
    /** In the order in which they go. */
    stars: readonly StarSpot[];
    /** Whether they are there already, from something else, and only have to be joined. */
    areThere?: boolean;
    /** Which of them are joined, by where they are in the list, the one that goes first in front. */
    lines: readonly (readonly [number, number])[];
    /** Seconds from the last star coming out until nothing is left. */
    stays: number;
    /** Which way all of it drifts at first, in metres per second. It slows down. */
    drift: Point;
}

/** Seconds from one star going to the next. */
const ONE_BY_ONE = 0.015;
/** The part of its life from which on a star melts away, as `stars` in `particles.ts` do. */
const GOES_FROM = 0.3;
/** How quickly a drift slows down, per second. */
const DRAG = 1.6;
/** Seconds that a line takes from one star to the other, and the part of its length that it leaves free before each. */
const LINE = { draws: 0.07, gap: 0.07 };

interface Line {
    from: Point;
    to: Point;
    /** When each of its stars came out, as those have drifted since then. */
    fromBorn: number;
    toBorn: number;
    drift: Point;
    begins: number;
    /** When it begins to go, with the first of its stars, and when it is gone. */
    goes: number;
    ends: number;
    color: Four;
}

const travel = (seconds: number) => (1 - Math.exp(-DRAG * Math.max(0, seconds))) / DRAG;

/**
 * Stars that come out one after another and stay where they are, but for a slow drift that they share, with thin lines between
 * them. Soon they melt away in the same order, and the lines with them.
 */
export function createConstellations(stage: Stage) {
    const layer = createStarLines(stage.scene, 256);
    let lines: Line[] = [];
    const [from, to] = [createFour(), createFour()];

    const isOver = ({ ends }: Line) => stage.clock >= ends;
    const place = (out: typeof from, at: Point, { drift }: Line, seconds: number, last: number) => {
        const far = travel(seconds);
        return setFour(
            out,
            at[0] + drift[0] * far,
            at[1] + drift[1] * far,
            at[2] + drift[2] * far,
            last,
        );
    };
    stage.layer({
        flush() {
            const { clock } = stage;
            if (lines.some(isOver)) lines = lines.filter((line) => !isOver(line));
            for (const line of lines) {
                if (clock < line.begins) continue;
                const drawn = Math.min(1, (clock - line.begins) / LINE.draws);
                const gone = Math.max(0, (clock - line.goes) / (line.ends - line.goes));
                layer.add(
                    place(from, line.from, line, clock - line.fromBorn, gone),
                    place(to, line.to, line, clock - line.toBorn, drawn),
                    line.color,
                );
            }
            layer.flush();
        },
    });

    return ({ theme, stars, areThere, lines: joined, stays, drift }: Constellation): void => {
        const { clock } = stage;
        const all = Math.max(0, ...stars.map(({ delay }) => delay)) + stays;
        const getLife = (index: number) => {
            const { delay = 0 } = stars[index] ?? {};
            return Math.max(0.1, all - delay - (stars.length - 1 - index) * ONE_BY_ONE);
        };
        for (const [index, { at, delay, size }] of areThere ? [] : stars.entries())
            stage.particles.emit('stars', {
                ...{ position: at, velocity: drift, delay, size, drag: DRAG },
                ...{ life: getLife(index), color: rgb(theme.main) },
            });
        const color = rgb(theme.main, 0.5);
        for (const [one, other] of joined) {
            const [a, b] = [stars[one], stars[other]];
            if (!a || !b) continue;
            const first = Math.min(one, other);
            const born = clock + (stars[first]?.delay ?? 0);
            lines.push({
                ...{ from: a.at, to: b.at, drift, color },
                ...{ fromBorn: clock + a.delay, toBorn: clock + b.delay },
                begins: clock + Math.max(a.delay, b.delay),
                goes: born + getLife(first) * GOES_FROM,
                ends: born + getLife(first),
            });
        }
    };
}

/** Thin lines from star to star. `from` and `to` are the ends of one, with the part of it that is gone and the part that is drawn. */
export function createStarLines(scene: THREE.Scene, count: number) {
    const [from, to] = [four('from'), four('to')];
    const material = createGlowingMaterial();
    const gone = from.w;
    material.vertexNode = createRibbon(
        (part) => mix(from.xyz, to.xyz, part.mul(1 - 2 * LINE.gap).add(LINE.gap)),
        () => gone.mul(0.03).add(0.035),
    );
    const { x: along, y } = uv();
    const across = y.mul(2).sub(1);
    const line = across
        .mul(across)
        .mul(-5)
        .exp()
        .mul(ramp(1, 0.7, abs(across)));
    const isDrawn = ramp(to.w.mul(1.3), to.w.mul(1.3).sub(0.3), along);
    // Clearest in the middle, so that it seems to begin and end in nothing.
    const soft = ramp(0, 0.22, along).mul(ramp(1, 0.78, along));
    material.colorNode = four('main')
        .xyz.mul(line)
        .mul(soft)
        .mul(isDrawn)
        .mul(ramp(1, 0, gone))
        .mul(0.75);
    const strip = new THREE.PlaneGeometry(1, 1, 4, 1);
    const layer = createLayer(scene, strip, material, ['from', 'to', 'main'], count);
    layer.mesh.renderOrder = 6;
    return layer;
}

/** Calm stars that are told anew in every frame, as the particles are that stay on their own. `place` is the middle and half the width, and `state` how far it is turned and how much of it there is. */
export function createStarSprites(scene: THREE.Scene, count: number) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, state.x, 0.05);
    const at = uv().mul(2).sub(1);
    const far = at.length();
    const star = paintSoftStar(far, four('main').xyz);
    material.colorNode = star.color.mul(state.y);
    material.opacityNode = star.opacity.mul(state.y);
    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1),
        material,
        ['place', 'state', 'main'],
        count,
    );
    layer.mesh.renderOrder = 6;
    return layer;
}
