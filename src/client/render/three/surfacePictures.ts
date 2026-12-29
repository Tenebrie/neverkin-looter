import * as THREE from 'three/webgpu';
import { float, int, mix, texture, uv, vec3 } from 'three/tsl';
import { roundEdges } from './roundedEdges.ts';
import type { SurfaceName } from './surfaces.ts';
import { getSurfaceFiles, MOST_TINT, SURFACE_METRES, SURFACE_SIZE, SURFACES } from './surfaces.ts';

/** The pictures of all surfaces, one layer each, so that one material shows them all and what is made of them is drawn at once. */
export interface SurfacePictures {
    /** What colours are multiplied with in rgb, and the roughness in a. */
    look: THREE.DataArrayTexture;
    /** Which way the surface leans, along the grain and across it. */
    lean: THREE.DataArrayTexture;
    /** How rough each surface is where nothing is wrong with it, from 0 to 1, in the order of `SURFACES`. */
    plain: readonly number[];
}

/** What a surface without its pictures shows: the plain colours of its parts, flat and matte. */
const PLAIN = { look: [255 / MOST_TINT, 255 / MOST_TINT, 255 / MOST_TINT, 217], lean: [128, 128] };

/** The numbers of a picture as they are in its file. */
async function readPixels(file: string): Promise<Uint8ClampedArray> {
    const answer = await fetch(file);
    if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
    const picture = await createImageBitmap(await answer.blob(), { colorSpaceConversion: 'none' });
    const canvas = new OffscreenCanvas(SURFACE_SIZE, SURFACE_SIZE);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('There is no canvas to read pictures with');
    context.drawImage(picture, 0, 0);
    picture.close();
    return context.getImageData(0, 0, SURFACE_SIZE, SURFACE_SIZE).data;
}

function createLayers(
    data: Uint8Array<ArrayBuffer>,
    format: THREE.PixelFormat,
): THREE.DataArrayTexture {
    const layers = new THREE.DataArrayTexture(data, SURFACE_SIZE, SURFACE_SIZE, SURFACES.length);
    layers.format = format;
    layers.wrapS = THREE.RepeatWrapping;
    layers.wrapT = THREE.RepeatWrapping;
    layers.magFilter = THREE.LinearFilter;
    // What is too small for a pixel fades into its surroundings, so that nothing flickers.
    layers.minFilter = THREE.LinearMipmapLinearFilter;
    layers.generateMipmaps = true;
    layers.needsUpdate = true;
    return layers;
}

/** The roughness that half of a layer lies below, which is that of what isn't rusty or torn. */
export function findPlainRoughness(look: Uint8Array): number {
    const values = Uint8Array.from({ length: look.length / 4 }, (_, i) => look[i * 4 + 3] ?? 0);
    return (values.sort()[values.length >> 1] ?? 0) / 255;
}

/** Loads the pictures of every surface. One whose pictures are missing or broken stays plain, with a warning. */
export async function loadSurfacePictures(): Promise<SurfacePictures> {
    const pixels = SURFACE_SIZE * SURFACE_SIZE;
    const look = new Uint8Array(pixels * SURFACES.length * 4);
    const lean = new Uint8Array(pixels * SURFACES.length * 2);
    await Promise.all(
        SURFACES.map(async (name: SurfaceName, layer) => {
            const start = layer * pixels;
            try {
                const files = getSurfaceFiles(name);
                const [color, relief] = await Promise.all([
                    readPixels(files.color),
                    readPixels(files.relief),
                ]);
                for (let i = 0; i < pixels; i++) {
                    for (let c = 0; c < 3; c++) look[(start + i) * 4 + c] = color[i * 4 + c] ?? 0;
                    look[(start + i) * 4 + 3] = relief[i * 4 + 2] ?? 0;
                    lean[(start + i) * 2] = relief[i * 4] ?? 0;
                    lean[(start + i) * 2 + 1] = relief[i * 4 + 1] ?? 0;
                }
            } catch (error) {
                console.warn(`The surface ${name} couldn't be loaded`, error);
                for (let i = start; i < start + pixels; i++) {
                    look.set(PLAIN.look, i * 4);
                    lean.set(PLAIN.lean, i * 2);
                }
            }
        }),
    );
    return {
        look: createLayers(look, THREE.RGBAFormat),
        lean: createLayers(lean, THREE.RGFormat),
        plain: SURFACES.map((_, layer) =>
            findPlainRoughness(look.subarray(layer * pixels * 4, (layer + 1) * pixels * 4)),
        ),
    };
}

/**
 * Reads the surface that a shape has, by its `uv` in metres. `weathering` is which one it is, how strongly it shows, from 0
 * for a plain colour to 1, and how damp it is, as water levels out what is small. `edges` is for flat boards, see `roundEdges`.
 */
export function readSurface(
    { look, lean, plain }: SurfacePictures,
    weathering: THREE.Node<'vec3'>,
    edges: THREE.Node<'vec3'>,
) {
    const at = uv().div(SURFACE_METRES);
    const which = int(weathering.x.add(0.5));
    const strength = weathering.y;
    const seen = texture(look, at).depth(which);
    const rounded = roundEdges(edges);
    const calm = plain
        .map((rough, layer) => which.equal(layer).select(float(rough), float(0)))
        .reduce((sum, one) => sum.add(one), float(0));
    const slope = texture(lean, at)
        .depth(which)
        .xy.mul(2)
        .sub(1)
        .mul(strength.mul(weathering.z.mul(-0.75).add(1)))
        .add(rounded.slope);
    // Both together may lean further than a normal can, which `normalMap` levels out.
    const up = slope.dot(slope).oneMinus().max(0.2).sqrt();
    return {
        tint: seen.rgb.mul(MOST_TINT).sub(1).mul(strength).add(1).mul(rounded.shade),
        // Or rust would show as dull spots in the light of lamps, however little of it there is.
        roughness: mix(calm, seen.a, strength),
        matte: rounded.matte,
        /** As `normalMap` takes it. */
        relief: vec3(slope, up).mul(0.5).add(0.5),
    };
}
