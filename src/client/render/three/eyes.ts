import * as THREE from 'three/webgpu';
import type { Spot, Surface } from './facetedSkin.ts';
import { layOnSkin } from './facetedSkin.ts';

// The eyes of everyone who has a face of few large planes: a dark almond, an iris in one colour that nearly fills it, one
// small glint, and an upper lid that says what they think of you. Level ones that are wide open are friendly, and slanted ones creepy (the user). Every people gives its own measurements and colours.

/** Where an eye is and how it is cut, all in metres except for angles. The left one mirrors the right one. */
export interface EyeCut {
    /** Where its middle is: how far around from straight ahead, in radians, and how high on the head. */
    around: number;
    y: number;
    /** How far it reaches from there to either corner, and up and down. */
    half: number;
    top: number;
    bottom: number;
    /** How much higher its outer corner is than the inner one, in radians. */
    tilt: number;
    /** The radius of the iris, and how far its middle is above that of the eye. */
    iris: number;
    rise: number;
    /** The radius of a pupil in it. A dark iris has none, as nobody would see it. */
    pupil?: number;
    glint: number;
    /** How far the upper lid is open above the middle, as a share of `top`: at the inner corner, and at the outer one. */
    lid: { inner: number; outer: number };
    /** How thick the line under that lid is where it is thickest. */
    line: number;
}

export interface EyeColors {
    /** Of the almond, the line and the pupil. */
    dark: THREE.Color;
    iris: THREE.Color;
    /** Of the upper lid: that of the face, in its own shade. */
    lid: THREE.Color;
}

const GLINT = new THREE.Color(0xf4f0ea);
/** How far the almond reaches out around the eye, in metres. */
const RIM = 0.005;
/** How far above the skin each layer lies, in metres. Far enough apart not to flicker from the game's camera. */
const LAYERS = {
    almond: 0.002,
    iris: 0.0035,
    pupil: 0.005,
    glint: 0.0065,
    lid: 0.006,
    line: 0.0078,
};
/** Few corners, as on everything else. */
const ACROSS = Array.from({ length: 5 }, (_, index) => index / 2 - 1);
const CORNERS = { iris: 7, pupil: 5, glint: 4 };

/** A spot around an eye: away from the nose, and up, on the slant that it has. */
type Local = readonly [along: number, up: number];

/** How many metres one goes around a skin there for every radian. */
function measureRadian(skin: Surface, { around, y }: Pick<EyeCut, 'around' | 'y'>): number {
    const off = 0.05;
    const [from, to] = [skin.find([around - off, y]), skin.find([around + off, y])];
    return from.at.distanceTo(to.at) / (off * 2);
}

/** Both eyes, painted, to lie on a skin, or `over` metres above it where there are markings around them. */
export function createEyes(
    skin: Surface,
    cut: EyeCut,
    colors: EyeColors,
    over = 0,
): THREE.BufferGeometry[] {
    const { around, y, half, top, bottom, tilt, lid } = cut;
    const radian = measureRadian(skin, cut);
    const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
    /** How far the eye reaches up and down this far along it, from -1 at its inner corner to 1. */
    const getTop = (part: number) => top * (1 - Math.abs(part) ** 2.4);
    const getBottom = (part: number) => -bottom * (1 - Math.abs(part) ** 2);
    /** The edge of the upper lid, which never opens further than the eye. */
    const getLid = (part: number) => {
        const open = lid.inner + (lid.outer - lid.inner) * ((part + 1) / 2);
        return Math.max(getBottom(part), Math.min(getTop(part), top * open));
    };
    const clampIn = ([along, up]: Local): Local => {
        const part = Math.min(1, Math.max(-1, along / half));
        return [part * half, Math.min(getLid(part), Math.max(getBottom(part), up))];
    };
    const createDisc = (radius: number, x: number, up: number, corners: number) =>
        Array.from({ length: corners }, (_, index) => {
            const angle = ((index + 0.5) / corners) * Math.PI * 2;
            return clampIn([x + Math.cos(angle) * radius, up + Math.sin(angle) * radius]);
        });

    const almond = [
        ...ACROSS.map((part): Local => [part * (half + RIM), getTop(part) + RIM]),
        ...ACROSS.slice(1, -1)
            .toReversed()
            .map((part): Local => [part * (half + RIM), getBottom(part) - RIM]),
    ];
    const cover = [
        ...ACROSS.map((part): Local => [part * (half + RIM), getLid(part)]),
        ...ACROSS.toReversed().map((part): Local => [
            part * (half + RIM * 1.6),
            getTop(part) + RIM * 1.6,
        ]),
    ];
    // It swells outwards, and runs out into a wing.
    const swell = (part: number) => cut.line * (0.35 + 0.65 * ((part + 1) / 2));
    const line = [
        ...ACROSS.map((part): Local => [part * (half + RIM), getLid(part) - 0.001]),
        [half + RIM * 2.6, getLid(1) + cut.line * 1.3] as const,
        ...ACROSS.toReversed().map((part): Local => [
            part * (half + RIM),
            getLid(part) + swell(part),
        ]),
    ];
    return [-1, 1].flatMap((side) => {
        const lay = (outline: readonly Local[], above: number, color: THREE.Color) =>
            layOnSkin(
                skin,
                outline.map(([along, up]): Spot => [
                    (around + (along * cos - up * sin) / radian) * side,
                    y + along * sin + up * cos,
                ]),
                over + above,
                color,
            );
        const { iris, rise, pupil, glint } = cut;
        return [
            lay(almond, LAYERS.almond, colors.dark),
            lay(createDisc(iris, 0, rise, CORNERS.iris), LAYERS.iris, colors.iris),
            ...(pupil
                ? [lay(createDisc(pupil, 0, rise, CORNERS.pupil), LAYERS.pupil, colors.dark)]
                : []),
            // The light comes from one side for both of them.
            lay(
                createDisc(glint, side * iris * 0.36, rise + iris * 0.3, CORNERS.glint),
                LAYERS.glint,
                GLINT,
            ),
            lay(cover, LAYERS.lid, colors.lid),
            lay(line, LAYERS.line, colors.dark),
        ];
    });
}

/** How a brow lies over an eye, in metres from the middle of that. */
export interface BrowCut {
    /** How high it begins, at the nose, where it bends, and where it ends, and how far along each of those is. */
    points: readonly [start: Local, bend: Local, end: Local];
    /** How thick it is where it begins. It ends in a point. */
    thick: number;
}

/** Both brows, painted, to lie on a skin over eyes that are there. */
export function createBrows(
    skin: Surface,
    eye: Pick<EyeCut, 'around' | 'y'>,
    { points, thick }: BrowCut,
    color: THREE.Color,
): THREE.BufferGeometry[] {
    const radian = measureRadian(skin, eye);
    const [start, bend, end] = points;
    const outline: Local[] = [
        [start[0], start[1] - thick / 2],
        [bend[0], bend[1] - thick * 0.4],
        end,
        [bend[0], bend[1] + thick * 0.45],
        [start[0], start[1] + thick / 2],
    ];
    return [-1, 1].map((side) =>
        layOnSkin(
            skin,
            outline.map(([along, up]): Spot => [(eye.around + along / radian) * side, eye.y + up]),
            LAYERS.line,
            color,
        ),
    );
}

/** On the head of a person: small, level and wide open. The user calls them perfect. Their colours tell peoples apart. */
export const KIND_EYES: EyeCut = {
    ...{ around: 0.42, y: 0.004, half: 0.029, top: 0.025, bottom: 0.021, tilt: -0.03 },
    ...{ iris: 0.021, rise: 0.001, glint: 0.007 },
    lid: { inner: 1, outer: 0.84 },
    line: 0.0045,
};
export const KIND_BROW: BrowCut = {
    points: [
        [-0.024, 0.045],
        [0.01, 0.05],
        [0.04, 0.038],
    ],
    thick: 0.009,
};
