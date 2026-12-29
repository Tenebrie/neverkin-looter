import * as THREE from 'three/webgpu';
import { float, texture } from 'three/tsl';

/** Pixels in each direction. */
const SIZE = 512;
/** How many bumps fit side by side in the whole picture, for each of its four kinds of noise. */
const BUMPS = [8, 16, 32, 64] as const;
/** What the brightest pixel stands for. Noise hardly ever gets there. */
const MOST = 0.8;
/** Metres that the picture covers on the floor. Nothing on it is large enough for one to see that it repeats. */
const METRES = 5.2;

/**
 * Random slopes at the corners of a grid, and smooth hills between them, as many down as across unless told. It goes on at
 * the other side where it ends.
 */
export function createHills(
    bumps: number,
    random: () => number,
    down = bumps,
): (x: number, y: number) => number {
    const slopes = Array.from({ length: bumps * down }, () => {
        const angle = random() * Math.PI * 2;
        return [Math.cos(angle), Math.sin(angle)] as const;
    });
    const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    return (x, y) => {
        const [column, row] = [Math.floor(x * bumps), Math.floor(y * down)];
        const [dx, dy] = [x * bumps - column, y * down - row];
        const at = (right: number, below: number) => {
            const slope = slopes[((row + below) % down) * bumps + ((column + right) % bumps)];
            return slope ? slope[0] * (dx - right) + slope[1] * (dy - below) : 0;
        };
        const [u, v] = [smooth(dx), smooth(dy)];
        const top = at(0, 0) + (at(1, 0) - at(0, 0)) * u;
        const bottom = at(0, 1) + (at(1, 1) - at(0, 1)) * u;
        return top + (bottom - top) * v;
    };
}

/** The same numbers every time, from 0 to 1. */
function createRandom(): () => number {
    let state = 7;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) | 0;
        return (state >>> 0) / 2 ** 32;
    };
}

/**
 * Noise that was worked out once, for what covers much of the floor: reading it takes far less than making it for each
 * pixel, of which marks have millions.
 */
export function createFloorNoise() {
    const random = createRandom();
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    for (const [channel, bumps] of BUMPS.entries()) {
        const hills = createHills(bumps, random);
        for (let i = 0; i < SIZE * SIZE; i++) {
            const height = hills((i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE);
            pixels[i * 4 + channel] = Math.round((height / MOST / 2 + 0.5) * 255);
        }
    }
    const picture = new THREE.DataTexture(pixels, SIZE, SIZE);
    picture.wrapS = THREE.RepeatWrapping;
    picture.wrapT = THREE.RepeatWrapping;
    picture.magFilter = THREE.LinearFilter;
    picture.minFilter = THREE.LinearMipmapLinearFilter;
    picture.generateMipmaps = true;
    picture.needsUpdate = true;
    const read = (at: THREE.Node<'vec2'>) => texture(picture, at);
    const spread = (value: THREE.Node<'vec4'>) => value.sub(0.5).mul(MOST * 2);

    return {
        /** Four kinds, each from about -0.5 to 0.5, with bumps of about 65, 33, 16 and 8 centimetres. */
        at: (metres: THREE.Node<'vec2'>): THREE.Node<'vec4'> => spread(read(metres.div(METRES))),
        /** The same, once over the whole picture as each number goes from 0 to 1, where it meets itself. */
        around: (point: THREE.Node<'vec2'>): THREE.Node<'vec4'> =>
            spread(read(point).level(float(0))),
    };
}

export type FloorNoise = ReturnType<typeof createFloorNoise>;
