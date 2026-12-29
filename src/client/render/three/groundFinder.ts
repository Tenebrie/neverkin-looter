import * as THREE from 'three/webgpu';
import { uniform, vec2, vec4 } from 'three/tsl';

/** Further than this at once is another place rather than a move, in parts of the screen. */
const JUMP = 0.5;

/** Tells whoever draws over the finished picture where the ground is in it. Call `follow` before each picture. */
export function createGroundFinder(camera: THREE.Camera) {
    const toClip = uniform(new THREE.Matrix4());
    const fromClip = uniform(new THREE.Matrix4());
    const moved = uniform(new THREE.Vector2());
    /** What was in the middle of the screen in the last picture. */
    const middle = new THREE.Vector3();
    const [near, far] = [new THREE.Vector3(), new THREE.Vector3()];
    const at = new THREE.Vector3();
    /** Added up in full, as a shader would lose the small steps. */
    const all = { x: 0, y: 0 };

    const unproject = (spot: THREE.Node<'vec2'>, depth: number) => {
        const { x, y } = spot;
        const point = fromClip.mul(vec4(x.mul(2).sub(1), y.mul(-2).add(1), depth, 1));
        return point.xyz.div(point.w);
    };
    return {
        nodes: {
            moved,
            toGround(spot: THREE.Node<'vec2'>): THREE.Node<'vec2'> {
                const [from, to] = [unproject(spot, 0.1).toVar(), unproject(spot, 0.9).toVar()];
                const way = to.sub(from);
                return from.add(way.mul(from.y.div(way.y).negate())).xz;
            },
            toScreen(onGround: THREE.Node<'vec2'>): THREE.Node<'vec2'> {
                const { x, y } = onGround;
                const point = toClip.mul(vec4(x, 0, y, 1));
                const seen = point.xy.div(point.w);
                return vec2(seen.x.mul(0.5).add(0.5), seen.y.mul(-0.5).add(0.5));
            },
        },
        follow(): void {
            toClip.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            fromClip.value.copy(toClip.value).invert();
            at.copy(middle).applyMatrix4(toClip.value);
            const [x, y] = [at.x / 2, -at.y / 2];
            if (Math.hypot(x, y) < JUMP) {
                // Whole numbers of any square fit in it, as each look only uses what is left over.
                all.x += x;
                all.y += y;
            } else [all.x, all.y] = [0, 0];
            moved.value.set(all.x, all.y);
            near.set(0, 0, 0.1).applyMatrix4(fromClip.value);
            far.set(0, 0, 0.9).applyMatrix4(fromClip.value).sub(near);
            middle.copy(near).addScaledVector(far, -near.y / far.y);
        },
    };
}
