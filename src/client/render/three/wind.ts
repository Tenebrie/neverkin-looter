import * as THREE from 'three/webgpu';
import { float, max, mix, sin, uniform, uv, vec2, vec3 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createInstances, four, tint } from './instances.ts';

/** Where the wind blows, on the ground: east and a little south, across the screen. */
export const WIND = [0.86, 0.51] as const;

/** At most this many curls of wind at once. */
const WISPS = 4;
/** Units per second that a curl drifts downwind. */
const DRIFT = 1.4;
/** Where curls start, around the middle of the screen. */
const SPREAD = { x: 10, z: 7 };

/**
 * Thin curls of wind that drift across the town now and then, draw themselves, curl once and fade.
 * Their whole path is worked out in the shader; the CPU only starts a new one when one is done.
 */
export function createWind(scene: THREE.Scene) {
    const clock = uniform(0);
    const wisp = four('wisp');
    const look = four('look');
    const [windX, windZ] = WIND;
    const downwind = new THREE.Vector3(windX, 0, windZ);
    // Upwards on the screen, square to the wind, so each curl faces the camera.
    const screenUp = new THREE.Vector3(0, 0.545, -0.839);
    const up = screenUp.sub(downwind.clone().multiplyScalar(screenUp.dot(downwind))).normalize();

    const length = look.x;
    const curl = look.y;
    const age = clock.sub(wisp.w);
    const progress = age.div(max(look.z, 0.001));
    /** A point of the path at s from 0 to 1, along the wind and up: straight, then a curl. */
    const pathAt = (s: THREE.Node<'float'>) => {
        const straight = vec2(s.div(0.62).mul(length), sin(s.mul(9).add(look.w)).mul(0.05));
        const turn = s.sub(0.62).div(0.38).clamp(0, 1);
        const angle = turn.mul(Math.PI * 1.75);
        const radius = length.mul(0.18).mul(turn.mul(-0.45).add(1));
        const curled = vec2(
            length.add(sin(angle).mul(radius)),
            curl.mul(length.mul(0.18).sub(angle.cos().mul(radius))),
        );
        return mix(straight, curled, s.greaterThan(0.62).select(float(1), float(0)));
    };
    const along = uv().x;
    const side = uv().y.sub(0.5).mul(2);
    const here = pathAt(along);
    const ahead = pathAt(along.add(0.01)).sub(here).normalize();
    // Drawn from its tail to its head as it goes, and fading as a whole at the end.
    const head = progress.mul(1.3);
    const shown = ramp(head.sub(0.55), head.sub(0.25), along)
        .mul(ramp(head.add(0.02), head.sub(0.03), along))
        .mul(ramp(0, 0.15, progress))
        .mul(ramp(1, 0.7, progress));
    const width = along.mul(Math.PI).sin().sqrt().mul(0.05).mul(shown.sqrt());
    const flat = here.add(vec2(ahead.y.negate(), ahead.x).mul(side.mul(width)));
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    material.positionNode = wisp.xyz
        .add(vec3(windX, 0, windZ).mul(flat.x.add(age.mul(DRIFT))))
        .add(vec3(up.x, up.y, up.z).mul(flat.y));
    material.colorNode = tint(0xe6eeff);
    material.opacityNode = shown.mul(0.6);

    const shape = new THREE.PlaneGeometry(1, 1, 40, 1);
    const group = new THREE.Group();
    const instances = createInstances(group, shape, material, ['wisp', 'look'], WISPS);
    instances.mesh.renderOrder = 4;
    scene.add(group);
    const endsAt = new Array<number>(WISPS).fill(0);

    return {
        /** Curls start around the focus, only while the town is shown. */
        show(focus: { x: number; y: number }, now: number, isShown: boolean): void {
            group.visible = isShown;
            clock.value = now;
            let changed = false;
            for (let i = 0; i < WISPS; i++) {
                if (now < (endsAt[i] ?? 0)) continue;
                const life = 2.4 + Math.random() * 1.2;
                // Now and then: each one waits a while before it starts.
                const born = now + Math.random() * 4;
                endsAt[i] = born + life;
                const x = focus.x + (Math.random() * 2 - 1) * SPREAD.x - windX * 2;
                const z = focus.y + (Math.random() * 2 - 1) * SPREAD.z - windZ * 2;
                instances.write(i, [
                    [x, 1 + Math.random() * 1.6, z, born],
                    [
                        2 + Math.random() * 1.2,
                        Math.random() < 0.7 ? 1 : -1,
                        life,
                        Math.random() * 6,
                    ],
                ]);
                changed = true;
            }
            if (changed) instances.upload(0, WISPS);
            instances.show(WISPS);
        },
    };
}
