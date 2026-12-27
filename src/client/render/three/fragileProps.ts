import * as THREE from 'three/webgpu';
import type { Vec2 } from '../../../sim/world.ts';
import type { ToppledView } from '../renderer.ts';
import type { FallingThing, ToWall, Walker } from './fallingApart.ts';
import { createFall } from './fallingApart.ts';
import type { BrokenShape } from './brokenShapes.ts';
import { breakShape } from './brokenShapes.ts';

/** How far pieces can get from where something stood, for whether they are in view. */
const SPREAD = 6;
/** Further from whoever we look at, nothing moves. */
const FAR = 30;

interface Broken extends BrokenShape {
    fall: FallingThing;
    /** Around each piece's own middle, as `shape` has where they are now. */
    own: { position: Float32Array; normal: Float32Array };
}

/** One thing that stands around until it is knocked over. */
export interface FragileProp {
    object: THREE.Object3D;
    extent: THREE.Box3;
    /** Falls over once it is `toppled`, and lies there in pieces. */
    show(
        toppled: ToppledView | undefined,
        seconds: number,
        around: { focus: Vec2; walkers: readonly Walker[]; toWall: ToWall },
    ): void;
    dispose(): void;
}

const [corner, way] = [new THREE.Vector3(), new THREE.Vector3()];

/** Takes over a whole shape, merged and placed in the world. `mirror` makes its image in the water, if it has one. */
export function createFragileProp(
    whole: THREE.BufferGeometry,
    foot: Readonly<Vec2>,
    material: THREE.Material,
    mirror?: (shape: THREE.BufferGeometry) => THREE.Mesh,
): FragileProp {
    const mesh = new THREE.Mesh(whole, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.add(mesh);
    let image = mirror?.(whole.clone());
    if (image) group.add(image);
    const extent = new THREE.Box3().setFromObject(group);
    let broken: Broken | undefined;

    const topple = ({ heading, speed, lands }: ToppledView) => {
        const { shape, pieces } = breakShape(whole);
        const copy = (name: string) => Float32Array.from(shape.getAttribute(name).array);
        const own = { position: copy('position'), normal: copy('normal') };
        const fall = createFall(pieces, { foot, heading, speed, lands });
        for (const name of ['position', 'normal'])
            (shape.getAttribute(name) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
        whole.dispose();
        mesh.geometry = shape;
        // It is only looked at from the box below, as measuring it anew all the time would be slow.
        mesh.frustumCulled = false;
        extent.expandByVector(way.set(SPREAD, 0, SPREAD));
        // The mirror only has whole things.
        image?.geometry.dispose();
        image?.removeFromParent();
        image = undefined;
        broken = { shape, pieces, fall, own };
        lay(broken);
    };

    const lay = ({ shape, pieces, fall, own }: Broken) => {
        const position = shape.getAttribute('position') as THREE.BufferAttribute;
        const normal = shape.getAttribute('normal') as THREE.BufferAttribute;
        for (const [index, { from, count }] of pieces.entries()) {
            const { at, turned } = fall.pieces[index]!;
            for (let i = from; i < from + count; i++) {
                corner
                    .fromArray(own.position, i * 3)
                    .applyQuaternion(turned)
                    .add(at);
                position.setXYZ(i, corner.x, corner.y, corner.z);
                way.fromArray(own.normal, i * 3).applyQuaternion(turned);
                normal.setXYZ(i, way.x, way.y, way.z);
            }
        }
        position.needsUpdate = true;
        normal.needsUpdate = true;
    };

    return {
        object: group,
        extent,
        show(toppled, seconds, { focus, walkers, toWall }) {
            if (toppled && !broken) topple(toppled);
            if (!broken || Math.hypot(foot.x - focus.x, foot.y - focus.y) > FAR) return;
            if (broken.fall.advance(seconds, walkers, toWall)) lay(broken);
        },
        dispose() {
            group.removeFromParent();
            mesh.geometry.dispose();
            image?.geometry.dispose();
        },
    };
}
