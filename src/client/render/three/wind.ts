import * as THREE from 'three/webgpu';
import { max, sin, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createInstances, four, tint } from './instances.ts';

/** Where the wind blows, on the ground: east and a little south, across the screen. */
export const WIND = [0.86, 0.51] as const;

/** At most this many streaks of wind at once. */
const WISPS = 4;
/** Where streaks start, around the middle of the screen. */
const SPREAD = { x: 10, z: 7 };
/** How much of a streak shows at once, as a part of its length. */
const SHOWN = 0.65;

const pick = (from: number, to: number) => from + Math.random() * (to - from);

/**
 * Thin streaks of wind that drift across the town now and then: gently wavy, tapered at both ends,
 * each different, and some with one loose loop somewhere along them. Each draws itself from its
 * tail and fades at its head. The whole path is worked out in the shader; the CPU only starts a new
 * streak when one is done.
 */
export function createWind(scene: THREE.Scene) {
    const clock = uniform(0);
    const wisp = four('wisp');
    const look = four('look');
    const style = four('style');
    const [windX, windZ] = WIND;
    const downwind = new THREE.Vector3(windX, 0, windZ);
    // Upwards on the screen, square to the wind, so each streak faces the camera.
    const screenUp = new THREE.Vector3(0, 0.545, -0.839);
    const up = screenUp.sub(downwind.clone().multiplyScalar(screenUp.dot(downwind))).normalize();

    const [length, loop, life, drift] = [look.x, look.y, look.z, look.w];
    const [waviness, waves, loopAt, thickness] = [style.x, style.y, style.z, style.w];
    const phase = wisp.w
        .mul(7.31)
        .fract()
        .mul(Math.PI * 2);
    const age = clock.sub(wisp.w);
    const progress = age.div(max(life, 0.001));
    /**
     * A point of the path at s from 0 to 1, along the wind and up: a gentle wave, and where it has
     * one, a loop of radius `loop` (its sign says which way), over a short stretch around `loopAt`.
     */
    const pathAt = (s: THREE.Node<'float'>) => {
        const wave = sin(
            s
                .mul(waves)
                .mul(Math.PI * 2)
                .add(phase),
        ).mul(waviness);
        const radius = loop.abs();
        // Short enough that the stroke turns back on itself: a loop rather than a bump.
        const stretch = radius.div(max(length, 0.001));
        const turn = smoothstep(loopAt.sub(stretch), loopAt.add(stretch), s).mul(Math.PI * 2);
        return vec2(
            // Forwards at the bottom of the loop and back over its top, as a ribbon does.
            s.mul(length).add(sin(turn).mul(radius)),
            wave.add(turn.cos().oneMinus().mul(loop)),
        );
    };
    const along = uv().x;
    const side = uv().y.sub(0.5).mul(2);
    const here = pathAt(along);
    const ahead = pathAt(along.add(0.004)).sub(here).normalize();
    // The part that shows runs from tail to head as it goes, tapered at both of its ends.
    const head = progress.mul(1 + SHOWN);
    const within = along.sub(head.sub(SHOWN)).div(SHOWN).clamp(0, 1);
    const taper = within.mul(Math.PI).sin();
    const fade = ramp(0, 0.1, progress).mul(ramp(1, 0.85, progress));
    const width = taper.max(0).pow(0.8).mul(thickness);
    const flat = here.add(vec2(ahead.y.negate(), ahead.x).mul(side.mul(width)));
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    material.positionNode = wisp.xyz
        .add(vec3(windX, 0, windZ).mul(flat.x.add(age.mul(drift))))
        .add(vec3(up.x, up.y, up.z).mul(flat.y));
    material.colorNode = tint(0xe6eeff);
    material.opacityNode = taper.mul(fade).mul(0.55);

    const shape = new THREE.PlaneGeometry(1, 1, 160, 1);
    const group = new THREE.Group();
    const instances = createInstances(group, shape, material, ['wisp', 'look', 'style'], WISPS);
    instances.mesh.renderOrder = 4;
    scene.add(group);
    const endsAt = new Array<number>(WISPS).fill(0);

    return {
        /** Streaks start around the focus, only while the town is shown. */
        show(focus: { x: number; y: number }, now: number, isShown: boolean): void {
            group.visible = isShown;
            clock.value = now;
            let changed = false;
            for (let i = 0; i < WISPS; i++) {
                if (now < (endsAt[i] ?? 0)) continue;
                const life = pick(2.2, 4);
                // Now and then: each one waits a while before it starts.
                const born = now + pick(0, 4);
                endsAt[i] = born + life;
                const length = pick(1.5, 5);
                const hasLoop = Math.random() < 0.35;
                const loop = hasLoop ? pick(0.2, 0.5) * (Math.random() < 0.5 ? 1 : -1) : 0;
                const x = focus.x + pick(-1, 1) * SPREAD.x - windX * length * 0.5;
                const z = focus.y + pick(-1, 1) * SPREAD.z - windZ * length * 0.5;
                instances.write(i, [
                    [x, pick(0.8, 2.6), z, born],
                    [length, loop, life, pick(0.8, 2)],
                    [pick(0.02, 0.14), pick(0.5, 2.2), pick(0.25, 0.75), pick(0.02, 0.05)],
                ]);
                changed = true;
            }
            if (changed) instances.upload(0, WISPS);
            instances.show(WISPS);
        },
    };
}
