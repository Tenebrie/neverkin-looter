import * as THREE from 'three/webgpu';

/**
 * How much further things may reach than they do at rest, in metres: the camera shakes by up to 1.1, and
 * people lean a little and turn.
 */
const MARGIN = 1.5;
/** Below anything that shadows fall on, which is the sea between its waves. */
const LOWEST = -2;
/** How far shadows reach that never come down, as multiples of the way from the light. */
const ENDLESS = 1000;

/** Tells what the camera could see of something, also when only its shadow falls into the picture. */
export function createSight() {
    const frustum = new THREE.Frustum();
    const toScreen = new THREE.Matrix4();
    const light = new THREE.Vector3();
    /** The corners of a box, and where the shadows of these end. Everything in shade is between them. */
    const points = Array.from({ length: 16 }, () => new THREE.Vector3());

    /** Whether all of it is on the side of a plane that can't be seen. */
    const isBehind = (plane: THREE.Plane): boolean => {
        for (let index = 0; index < points.length; index++) {
            const point = points[index];
            if (point && plane.distanceToPoint(point) >= 0) return false;
        }
        return true;
    };

    return {
        /** From here on, it goes by this camera, and by this place that the light with shadows is at. */
        look(camera: THREE.Camera, lightAt: THREE.Vector3): void {
            toScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
            frustum.setFromProjectionMatrix(toScreen, camera.coordinateSystem);
            light.copy(lightAt);
        },
        canSee({ min, max }: THREE.Box3): boolean {
            // Plain loops, as this runs for everything in town in every frame, and whatever it made would be garbage.
            for (let index = 0; index < 8; index++) {
                const corner = points[index];
                const end = points[index + 8];
                if (!corner || !end) continue;
                corner.set(
                    index & 1 ? max.x + MARGIN : min.x - MARGIN,
                    index & 2 ? max.y + MARGIN : min.y - MARGIN,
                    index & 4 ? max.z + MARGIN : min.z - MARGIN,
                );
                end.subVectors(corner, light);
                const reach = end.y < 0 ? (LOWEST - light.y) / end.y : ENDLESS;
                end.multiplyScalar(Math.min(Math.max(reach, 1), ENDLESS)).add(light);
            }
            for (let index = 0; index < frustum.planes.length; index++) {
                const plane = frustum.planes[index];
                if (plane && isBehind(plane)) return false;
            }
            return true;
        },
    };
}
