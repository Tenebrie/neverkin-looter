import * as THREE from 'three/webgpu';
import { abs, float, mix, sin, uv, vec3 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { jag } from '../looks/staticLook.ts';
import { followPresence } from '../markPresence.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';

type Point = readonly [number, number, number];
interface Arc {
    born: number;
    from: Point;
    to: Point;
    /** Which way it leaps out, and how far. */
    out: Point;
    seed: number;
}

/** Seconds for an arc to cool from white to nothing. */
const ARC_SECONDS = 0.6;
/** Arcs a second on whoever is hardly shocked, and on whoever is as much as anyone can be. */
const ARCS = { few: 1.6, many: 3.4 };

/** Arcs that leap from one spot of the body to another now and then, and cool slowly where they were. */
export function createStatic(stage: Stage): Effect {
    const lines = stage.layer(createArcs(stage.scene));
    return ({ theme }) => {
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const follow = followPresence(stage);
        const next = createStream(1);
        let arcs: Arc[] = [];
        // The first one leaps at once, and not all enemies' at the same time after that.
        let owed = 1 - Math.random() * 0.3;
        return (effect, seconds) => {
            const { radius, height = 1, left } = effect;
            const { x, y } = effect.position;
            const { much } = follow(effect, seconds);
            const rate = ARCS.few + (ARCS.many - ARCS.few) * much;
            const count = left === undefined ? next(seconds * rate * between(0.4, 1.6) + owed) : 0;
            owed = 0;
            for (let i = count; i > 0; i--) {
                const angle = Math.random() * TAU;
                const turn = between(1, 2.3) * (Math.random() < 0.5 ? -1 : 1);
                const spot = (at: number, up: number): Point => [
                    x + Math.cos(at) * radius * 0.9,
                    height * up,
                    y + Math.sin(at) * radius * 0.9,
                ];
                const low = between(0.15, 0.55);
                const reach = 0.16 + radius * 0.4;
                arcs.push({
                    born: stage.clock,
                    from: spot(angle, low),
                    to: spot(angle + turn, low + between(0.2, 0.42)),
                    out: [
                        Math.cos(angle + turn / 2) * reach,
                        between(0, 0.15),
                        Math.sin(angle + turn / 2) * reach,
                    ],
                    seed: Math.random() * 90,
                });
            }
            arcs = arcs.filter(({ born }) => stage.clock - born < ARC_SECONDS);
            for (const { born, from, to, out, seed } of arcs) {
                const heat = (1 - (stage.clock - born) / ARC_SECONDS) ** 2;
                stage.glows.add(
                    [
                        (from[0] + to[0]) / 2 + out[0] * 0.5,
                        (from[1] + to[1]) / 2,
                        (from[2] + to[2]) / 2 + out[2] * 0.5,
                        0.3 + radius * 0.7,
                    ],
                    rgb(theme.main, 0.35 * heat),
                );
                lines.add(
                    [...from, seed],
                    [...to, 0.13 + radius * 0.05],
                    [...out, (stage.clock - born) / ARC_SECONDS],
                    ...[hot, main],
                );
            }
        };
    };
}

/**
 * Jagged lines that bow outwards between two points. `from` is a point and a seed, and `to` a point and half the width.
 * `state` is how far it bows out, and how old it is, from 0 to 1.
 */
function createArcs(scene: THREE.Scene) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const material = createSheerMaterial();
    const span = to.xyz.sub(from.xyz);
    const aged = state.w;
    material.vertexNode = createRibbon(
        (part) => {
            const loose = ramp(0, 0.15, part)
                .mul(ramp(1, 0.85, part))
                .mul(span.length())
                .mul(0.085);
            const stray = (offset: number) => jag(part, 7, from.w.add(offset)).mul(loose);
            return from.xyz
                .add(span.mul(part))
                .add(state.xyz.mul(sin(part.mul(Math.PI))))
                .add(vec3(stray(0), stray(11), stray(23)));
        },
        () => to.w,
    );
    const u = uv().x;
    const side = abs(uv().y.mul(2).sub(1));
    // It cools from where it began, so that one sees which way it leapt.
    const heat = aged.mul(1.35).sub(u.mul(0.35)).clamp(0, 1).oneMinus();
    const metres = side.mul(to.w);
    const near = metres.div(heat.mul(0.012).add(0.006));
    const core = near.mul(near).negate().exp();
    const glow = metres
        .mul(mix(float(52), float(24), heat))
        .negate()
        .exp();
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const left = heat
        .max(0)
        .pow(1.5)
        .mul(ramp(1, 0.6, side))
        .mul(ramp(0, 0.06, u))
        .mul(ramp(1, 0.94, u));
    // White, then its colour, which deepens as it goes.
    material.colorNode = mix(main.mul(main).mul(1.25), hot.mul(1.7), ramp(0.45, 0.95, heat))
        .mul(core.mul(1.3))
        .add(main.mul(glow).mul(heat.mul(0.4).add(0.12)))
        .mul(left);
    material.opacityNode = core.mul(0.35).mul(left);
    const strip = new THREE.PlaneGeometry(1, 1, 28, 1);
    const names = ['from', 'to', 'state', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 256);
    layer.mesh.renderOrder = 6;
    return layer;
}
