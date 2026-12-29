import * as THREE from 'three/webgpu';
import {
    atan,
    cameraProjectionMatrix,
    cameraViewMatrix,
    cos,
    float,
    floor,
    fract,
    mix,
    positionGeometry,
    sin,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { EFFECT_SECONDS } from '../../renderer.ts';
import { ramp } from '../colorRamp.ts';
import type { Effect } from '../effects.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { paintDrop } from '../looks/lifeLook.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, easeOut, TAU } from '../stage.ts';
import { pick } from '../tendrils.ts';

/** How high the strand comes from, how high it ends in someone, and half the width of the band that it is drawn on. */
const [SKY, ENDS_AT, HALF] = [13, 0.9, 0.95];
/** Seconds until it is down, and until the last of it is gone from where it was. */
const FALLS = 0.07;
const STRAND_SECONDS = 1.05;
/** Metres between two of the drops that are left of it. */
const APART = 0.6;

const BLOSSOMS = 9;
/** Seconds that a blossom takes to open and to close, and that the first one stays. */
const [OPENS, CLOSES, STAYS] = [0.22, 0.45, 1.05];

/**
 * A thick strand of golden sap that strikes someone from above and is there at once. It bursts over them, and where it
 * was it draws together into drops and dries up. Blossoms open around their feet, and close one after the other.
 */
export function createSapStrike(stage: Stage): Effect {
    const strands = stage.layer(createStrands(stage.scene));
    const blossoms = stage.layer(createBlossoms(stage.scene));

    return (effect, { seed }) => {
        const { position, radius, theme } = effect;
        const { x, y } = position;
        const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
        const lean = [between(-1.1, 1.1), between(-1.1, 1.1)] as const;
        const around = Array.from({ length: BLOSSOMS }, (_, index) => {
            const angle = seed + (index / BLOSSOMS) * TAU + between(-0.22, 0.22);
            const out = radius * between(0.55, 1.05);
            return {
                at: [x + Math.cos(angle) * out, y + Math.sin(angle) * out] as const,
                size: between(0.2, 0.33),
                turn: between(0, TAU),
                opensAt: FALLS + out * 0.09,
                closesAt: STAYS + between(0, EFFECT_SECONDS.sapStrike - STAYS - CLOSES - 0.05),
            };
        });
        let age = 0;
        let hasLanded = false;
        /** It splashes up from them, and falls around them. */
        const land = () => {
            const drop = () => rgb(Math.random() < 0.6 ? theme.hot : theme.main, between(0.9, 1.7));
            stage.burst('dew', 26, effect, {
                ...{ speed: [1.2, 3.6], up: [1.8, 5], life: [0.55, 1], size: [0.05, 0.12] },
                ...{ color: drop, from: 0.25, height: 1.3, drag: 0.9, gravity: 10 },
            });
            stage.burst('sparks', 18, effect, {
                ...{ speed: [0.8, 3], up: [0.5, 2.6], life: [0.4, 0.9], size: [0.025, 0.05] },
                ...{ color: drop, from: 0.3, height: 1.2, drag: 2.2 },
            });
            // Lights the ground around them, no more.
            stage.flash(effect, 20, 0.4, 5);
        };
        return (_, seconds) => {
            age += seconds;
            if (!hasLanded && age >= FALLS) {
                hasLanded = true;
                land();
            }
            if (age < STRAND_SECONDS) strands.add([x, y, ...lean], [seed, age, 1, 0], hot, main);
            for (const { at, size, turn, opensAt, closesAt } of around) {
                const open = easeOut(Math.min(1, Math.max(0, (age - opensAt) / OPENS)));
                const closed = Math.min(1, Math.max(0, (age - closesAt) / CLOSES));
                const shown = open * (1 - closed * closed);
                if (shown > 0)
                    blossoms.add(
                        [at[0], 0.09, at[1], size],
                        [turn, shown, 1 - closed, 0],
                        hot,
                        main,
                    );
            }
            if (!hasLanded) return;
            const since = age - FALLS;
            const spread = Math.min(1, since / 0.7);
            const left = (1 - spread) ** 2;
            if (left > 0)
                stage.rings.add([x, y, radius * 1.25, 0], [spread, seed, 1.3 * left, 0], hot, main);
            // Warm in them, and slower to go than all the rest.
            const warmth = Math.max(0, 1 - since / 1.1) ** 2;
            stage.glows.add([x, CHEST + 0.3, y, radius * 1.15], rgb(theme.main, 1.1 * warmth));
            stage.glows.add([x, CHEST + 0.3, y, radius * 0.5], rgb(theme.hot, 0.9 * warmth));
        };
    };
}

/** `place` is where it ends on the ground, and how far it comes from the side. `state` is a seed and its age. */
function createStrands(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    const age = state.y;
    material.vertexNode = createRibbon(
        (part) => {
            // One long bend rather than corners, and straight down in the end.
            const bend = sin(part.mul(4.2).add(state.x)).mul(part).mul(0.45);
            const aside = part.mul(part);
            return vec3(
                place.x.add(place.z.mul(aside)).add(bend),
                part.mul(SKY - ENDS_AT).add(ENDS_AT),
                place.y.add(place.w.mul(aside)).add(bend.mul(0.6)),
            );
        },
        () => float(HALF),
    );
    const up = uv().x.mul(SKY - ENDS_AT);
    const side = uv().y.mul(2).sub(1).mul(HALF);
    /** From 0 as it lands to 1 as it is gone, a little sooner further up. */
    const aged = age
        .sub(FALLS)
        .div(STRAND_SECONDS - FALLS)
        .add(uv().x.mul(0.12))
        .clamp(0, 1);
    // It comes down with a round end.
    const front = age.div(FALLS).clamp(0, 1).oneMinus().mul(SKY);
    const fallen = ramp(front.sub(0.05), front.add(0.5), up.add(0.1));
    const swell = sin(up.mul(1.9).add(state.x).add(age.mul(-9)))
        .mul(0.13)
        .add(1);
    const thick = swell
        .mul(ramp(0.42, 0, aged))
        .mul(0.3)
        .mul(fallen);
    const inside = side.abs().div(thick.max(0.001)).oneMinus();
    const cover = ramp(0, 0.22, inside).mul(ramp(0, 0.03, thick));
    const heart = ramp(0.25, 0.95, inside);
    // As it thins, it gathers into drops of all sizes, which sink a little, and dry one by one.
    const cell = up.add(aged.mul(aged).mul(0.6)).div(APART).add(state.x);
    const own = pick(floor(cell).add(floor(state.x.mul(17))));
    const size = ramp(0.08, 0.32, aged)
        .mul(ramp(own.mul(0.35).add(0.64), own.mul(0.35).add(0.46), aged))
        .mul(own.mul(0.13).add(0.09));
    const at = vec2(
        side.sub(own.sub(0.5).mul(aged).mul(0.35)),
        fract(cell).sub(0.5).mul(APART),
    ).div(size.max(0.001));
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    // Light would turn the amber of the sap into orange.
    const gold = mix(main, hot, 0.3);
    const drop = paintDrop(at, at.length().oneMinus(), hot, main);
    const wet = ramp(0, 0.03, size);
    // The light around it is gone long before the sap is.
    const halo = side
        .abs()
        .div(HALF)
        .oneMinus()
        .max(0)
        .pow(3)
        .mul(ramp(0.4, 0, aged))
        .mul(fallen);
    material.colorNode = mix(gold.mul(0.85), hot.mul(1.1), heart.mul(0.8))
        .mul(cover)
        .add(drop.color.mul(wet).mul(1.3))
        .add(gold.mul(halo.mul(0.55)))
        .mul(state.z);
    material.opacityNode = cover.mul(0.9).add(drop.opacity.mul(wet)).mul(state.z).clamp(0, 1);
    const strip = new THREE.PlaneGeometry(1, 1, 40, 1);
    const layer = createLayer(scene, strip, material, ['place', 'state', 'hot', 'main'], 32);
    layer.mesh.renderOrder = 6;
    return layer;
}

/** Flowers that lie open on the ground. `place` is the middle and half as wide, and `state` how far one is turned and open, and its light. */
function createBlossoms(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    const corner = positionGeometry.xy.mul(2).mul(place.w).mul(state.y.mul(0.7).add(0.3));
    material.vertexNode = cameraProjectionMatrix.mul(
        cameraViewMatrix.mul(vec4(place.x.add(corner.x), place.y, place.z.add(corner.y), 1)),
    );
    const point = uv().mul(2).sub(1);
    const away = point.length();
    const petals = cos(atan(point.y, point.x).add(state.x).mul(5));
    // Slender while it is still closed.
    const reach = petals.mul(0.5).add(0.5).max(0).pow(0.6).mul(0.5).add(0.42).mul(state.y);
    const cover = ramp(0.02, -0.06, away.sub(reach)).mul(ramp(0, 0.08, state.y));
    const eye = ramp(0.24, 0.12, away);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const petal = mix(main, hot, ramp(0.1, 0.75, away));
    material.colorNode = mix(petal, main.mul(1.6), eye).mul(cover).mul(state.z);
    material.opacityNode = cover.mul(0.85).mul(state.z).clamp(0, 1);
    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1),
        material,
        ['place', 'state', 'hot', 'main'],
        192,
    );
    layer.mesh.renderOrder = 3;
    return layer;
}
