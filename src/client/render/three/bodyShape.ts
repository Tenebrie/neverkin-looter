import * as THREE from 'three/webgpu';
import { TAU } from './stage.ts';

/** How finely a body is measured: so many slices from its feet up, and so many directions around it. */
const SLICES = 12;
const SECTORS = 16;
/** Points on its surface are no further apart than this part of a slice. */
const SPACING = 0.5;
/**
 * A body is where most of its surface is: between these parts of that, from its feet up. So spines, ears and antennas
 * don't count, however far they stick out.
 */
const CORE = { low: 0.2, high: 0.8 };

/** Nothing on a body sticks out further than this, compared with how far out it is all around, such as a tail. */
const LONGEST = 2;

/**
 * What a body looks like to a weapon: how high the most of it is, and how far its surface is from its middle, at every
 * height and in every direction. All of it in the body's own space, so that it moves, turns and grows with it.
 */
export interface BodyShape {
    low: number;
    high: number;
    /** How far out it is in a direction, in radians from where it faces towards its right, at a height. */
    getReach: (height: number, direction: number) => number;
}

const [a, b, c, at] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
];

/** Calls `visit` with points all over the surface of a mesh, each with the area that it stands for. */
function walkSurface(
    mesh: THREE.Mesh,
    toBody: THREE.Matrix4,
    spacing: number,
    visit: (point: THREE.Vector3, area: number) => void,
): void {
    const { index } = mesh.geometry;
    const count = index?.count ?? mesh.geometry.getAttribute('position')?.count ?? 0;
    for (let corner = 0; corner + 2 < count; corner += 3) {
        for (const [offset, to] of [a, b, c].entries())
            mesh.getVertexPosition(
                index?.getX(corner + offset) ?? corner + offset,
                to,
            ).applyMatrix4(toBody);
        const area = at.subVectors(b, a).cross(c.clone().sub(a)).length() / 2;
        if (area === 0) continue;
        const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
        const steps = Math.min(24, Math.max(1, Math.ceil(longest / spacing)));
        for (let i = 0; i < steps; i++)
            for (let j = 0; j < steps - i; j++) {
                const [u, v] = [(i + 1 / 3) / steps, (j + 1 / 3) / steps];
                at.set(0, 0, 0)
                    .addScaledVector(a, 1 - u - v)
                    .addScaledVector(b, u)
                    .addScaledVector(c, v);
                visit(at, (area * 2) / (steps * (steps + 1)));
            }
    }
}

/**
 * Measures a body as it stands now, without what `isLeftOut`, such as the weapons in its hands. Takes a moment, so keep
 * the result until what it wears changes.
 */
export function measureShape(
    body: THREE.Object3D,
    height: number,
    isLeftOut: (part: THREE.Object3D) => boolean = () => false,
): BodyShape {
    body.updateMatrixWorld(true);
    const toBody = new THREE.Matrix4().copy(body.matrixWorld).invert();
    const toPart = new THREE.Matrix4();
    const slice = height / SLICES;
    const areas = new Float32Array(SLICES);
    const reaches = new Float32Array(SLICES * SECTORS);
    const getSlice = (level: number) =>
        Math.min(SLICES - 1, Math.max(0, Math.floor(level / slice)));
    const visit = ({ x, y, z }: THREE.Vector3, area: number) => {
        const own = getSlice(y);
        areas[own]! += area;
        const sector = Math.floor((Math.atan2(z, x) / TAU + 1) * SECTORS) % SECTORS;
        const spot = own * SECTORS + sector;
        reaches[spot] = Math.max(reaches[spot]!, Math.hypot(x, z));
    };
    const walk = (part: THREE.Object3D) => {
        if (!part.visible || isLeftOut(part)) return;
        if (part instanceof THREE.Mesh)
            walkSurface(
                part as THREE.Mesh,
                toPart.multiplyMatrices(toBody, part.matrixWorld),
                slice * SPACING,
                visit,
            );
        for (const child of part.children) walk(child);
    };
    walk(body);

    const all = areas.reduce((sum, area) => sum + area, 0);
    const findLevel = (share: number) => {
        let below = 0;
        for (const [index, area] of areas.entries()) {
            if (area > 0 && below + area >= all * share)
                return (index + (all * share - below) / area) * slice;
            below += area;
        }
        return height * share;
    };
    /** In a gap, such as between two legs, as far as beside it. */
    const getOwn = (own: number, sector: number) => {
        for (let aside = 0; aside <= SECTORS / 2; aside++) {
            const [one, other] = [sector + aside, sector - aside].map(
                (near) => reaches[own * SECTORS + ((near + SECTORS) % SECTORS)]!,
            );
            if (one! > 0 || other! > 0) return Math.max(one!, other!);
        }
        return 0;
    };
    const mosts = areas.map((_, own) => {
        const around = Array.from({ length: SECTORS }, (_, sector) => getOwn(own, sector));
        // Without those that a tail or an arm could be in, or it would make room for itself.
        const usual = around.sort((one, other) => one - other).slice(0, -2);
        return (LONGEST * usual.reduce((sum, reach) => sum + reach, 0)) / usual.length;
    });
    return {
        low: findLevel(CORE.low),
        high: findLevel(CORE.high),
        getReach(level, direction) {
            const own = getSlice(level);
            const place = (((direction / TAU) % 1) + 1) * SECTORS - 0.5;
            const [before, part] = [Math.floor(place), place % 1];
            const [one, next] = [before, before + 1].map((sector) => getOwn(own, sector % SECTORS));
            return Math.min(mosts[own]!, one! * (1 - part) + next! * part);
        },
    };
}
