import * as THREE from 'three/webgpu';
import type { Cover, Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import { color, createSkirtRows, darken } from './garmentShapes.ts';

const paint = new THREE.Color();

/** Open at the front, short there, and in long points at the back. */
export function createSplitSkirt({ main, trim }: Dyes): Garment {
    const [dark, lining] = [darken(main, 0.6), color(0x74434f)];
    return {
        slot: 'legs',
        cloth: [
            {
                ...{ from: 0.3, to: Math.PI * 2 - 0.3, columns: 17 },
                rows: createSkirtRows(0.6, 0.2),
                // Longest behind her, and in points.
                hem: (around) =>
                    -0.02 - 0.11 * Math.cos(around) - 0.045 * Math.cos(around * 5 + Math.PI),
                paint(column, row, isInside) {
                    if (isInside) return paint.copy(lining).multiplyScalar(0.7);
                    if (row === 5) return trim;
                    // Every other panel is a little darker, and all of them towards the hem.
                    const fold = column % 2 === 0 ? 1 : 0.86;
                    return paint
                        .copy(main)
                        .lerp(dark, row / 7)
                        .multiplyScalar(fold);
                },
            },
        ],
    };
}

/** Long and full, sewn from whatever there was. */
export function createPatchworkSkirt({ main, trim }: Dyes): Garment {
    const patches = [
        main,
        trim,
        color(0x5c6b45),
        color(0x7a3f38),
        color(0xa3936f),
        color(0x4d5a72),
    ];
    return {
        slot: 'legs',
        cloth: [
            {
                ...{ from: 0, to: Math.PI * 2, columns: 16 },
                rows: createSkirtRows(0.76, 0.19),
                hem: (around) => 0.025 * Math.sin(around + 1),
                paint(column, row, isInside) {
                    // Patches are two pieces wide, and shifted from one row to the next.
                    const patch = Math.floor((column + row * 3) / 2) + row * 5;
                    const one = patches[(patch * 7) % patches.length] ?? main;
                    const thread = row === 5 ? 0.6 : 1;
                    return paint.copy(one).multiplyScalar(isInside ? 0.45 : thread);
                },
            },
        ],
    };
}

/** Plain trousers, darker at the knees. */
export function createTrousers({ main, trim }: Dyes): Garment {
    const cloth: Cover = () => paint.copy(main);
    return {
        slot: 'legs',
        cover: {
            hips: (_corner, _normal, middle) => (middle.y < 0.17 ? paint.copy(main) : undefined),
            thigh: cloth,
            shin: (_corner, normal, middle) =>
                paint.copy(normal.x > 0.4 && middle.y > -0.1 ? trim : main),
        },
    };
}
