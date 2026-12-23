import { BAR, BUTTONS, MIST_HEIGHT, ORB_SIZE } from './barLayout.ts';
import { PRELUDE } from './barShader.ts';
import { BUTTON_SHADER } from './buttonShader.ts';
import type { Pass, Target, Uniforms } from './glPass.ts';
import { createPass, createTarget } from './glPass.ts';
import { HEALTH_LOOK } from './healthLook.ts';
import { createMistShader } from './mistShader.ts';
import { createOrbShader } from './orbShader.ts';
import { paintSymbols } from './symbolTexture.ts';
import { createTurns } from './turns.ts';
import type { VesselLook } from './vesselLook.ts';

/** Every part of the bar is drawn this many times a second, which its slow movements hardly need. */
const RATE = 60;
/** More pixels than this for each CSS pixel make no visible difference. */
const MOST_DENSE = 2;
/** Mist has no fine lines, and the more pixels it has, the slower it is. */
const MIST_DENSITY = 1;
/** Most often its graphics are back sooner than this, in milliseconds. */
const LOST_MS = 500;
/** How far around a button its shadow and light reach, as a part of its size. */
const BUTTON_REACH = 0.75;

const COPY = `${PRELUDE}
uniform sampler2D uPicture;
uniform vec2 uFrom;
void main() { color = texture(uPicture, (gl_FragCoord.xy - uFrom) / uSize); }`;
const NO_MIST = 'vec3 ownMist(vec2 p, float cloud, float vein) { return vec3(0.); }\n';

/** What the bar shows in this frame, as uniforms of its shaders. */
export interface BarPicture {
    health: Uniforms;
    /** What the class spends, if it has a vessel for it. */
    resource: { look: VesselLook; uniforms: Uniforms } | undefined;
    /** What the mist and the buttons go by. */
    shared: Uniforms;
    icons: readonly (string | undefined)[];
}

export interface BarPainter {
    /** Call every frame. It draws what is due. */
    draw(picture: BarPicture, seconds: number): void;
}

/**
 * Draws the orbs, the mist and the buttons. Nothing if the browser has no WebGL 2. `onLost` hears when
 * it can't draw for a while, as the browser took its graphics away, and when it can again.
 */
export function createBarPainter(
    canvas: HTMLCanvasElement,
    onLost: (isLost: boolean) => void,
): BarPainter | undefined {
    const gl = canvas.getContext('webgl2', {
        antialias: false,
        depth: false,
        // Not every frame draws it, and a report may ask for its picture at any time.
        preserveDrawingBuffer: true,
    });
    if (!gl) return undefined;

    let clock = 0;
    const createState = () => ({
        passes: new Map<string, Pass>(),
        targets: {
            health: createTarget(gl),
            resource: createTarget(gl),
            mist: createTarget(gl),
            buttons: createTarget(gl),
        },
        symbols: gl.createTexture(),
        icons: '',
        density: 0,
        hasResource: false,
    });
    let state = createState();
    const turns = createTurns(4, RATE);
    let waiting: ReturnType<typeof setTimeout> | undefined;
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        waiting = setTimeout(() => onLost(true), LOST_MS);
    });
    canvas.addEventListener('webglcontextrestored', () => {
        clearTimeout(waiting);
        onLost(false);
        state = createState();
    });

    /** `part` and `code` say which shader it is, and `write` its source, which is long. */
    const getPass = (part: string, code: string, write: (code: string) => string): Pass => {
        const key = part + code;
        let pass = state.passes.get(key);
        if (!pass) state.passes.set(key, (pass = createPass(gl, write(code))));
        return pass;
    };
    const bind = (unit: number, texture: WebGLTexture) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.activeTexture(gl.TEXTURE0);
    };
    const sizeOf = ({ width, height }: Target): Uniforms => ({
        uTime: clock,
        uSize: [width, height],
    });
    const drawOrb = (
        target: Target,
        { holds, tint, alloy }: Pick<VesselLook, 'holds' | 'tint' | 'alloy'>,
        uniforms: Uniforms,
    ) => {
        target.begin();
        // Only health has these.
        const without = { uShell: 0, uPoison: 0, uLow: 0 };
        getPass(
            'orb',
            holds,
            createOrbShader,
        )({
            ...without,
            ...uniforms,
            ...sizeOf(target),
            uTint: tint,
            uAlloy: alloy,
        });
    };

    const drawButtons = (shared: Uniforms) => {
        const { buttons, mist } = state.targets;
        buttons.begin();
        const pass = getPass('buttons', BUTTON_SHADER, String);
        bind(0, state.symbols);
        bind(1, mist.texture);
        const scale = state.density;
        // Their shadows may overlap.
        gl.enable(gl.BLEND);
        gl.enable(gl.SCISSOR_TEST);
        // Each only where it is, as every pixel costs.
        for (const [index, { x, y, size }] of BUTTONS.entries()) {
            const reach = size * BUTTON_REACH;
            const side = Math.ceil(reach * 2 * scale) + 1;
            gl.scissor(
                Math.floor((x - reach) * scale),
                Math.floor((BAR.height - y - reach) * scale),
                side,
                side,
            );
            pass({ ...shared, ...sizeOf(buttons), uWhich: index, uSymbols: 0, uMist: 1 });
        }
        gl.disable(gl.SCISSOR_TEST);
        gl.disable(gl.BLEND);
    };

    /** Puts the parts together. */
    const compose = () => {
        const { health, resource, mist, buttons } = state.targets;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        const copy = getPass('copy', COPY, String);
        const put = ({ texture }: Target, left: number, width: number, height: number) => {
            const scale = state.density;
            const [x, w, h] = [left, width, height].map((side) => Math.round(side * scale));
            gl.viewport(x ?? 0, 0, w ?? 0, h ?? 0);
            bind(0, texture);
            copy({ uPicture: 0, uFrom: [x ?? 0, 0], uSize: [w ?? 0, h ?? 0] });
        };
        put(mist, 0, BAR.width, MIST_HEIGHT);
        put(buttons, 0, BAR.width, MIST_HEIGHT);
        put(health, 0, ORB_SIZE, ORB_SIZE);
        if (state.hasResource) put(resource, BAR.width - ORB_SIZE, ORB_SIZE, ORB_SIZE);
        gl.disable(gl.BLEND);
    };

    return {
        draw({ health, resource, shared, icons }, seconds) {
            if (gl.isContextLost()) return;
            clock += seconds;
            // What one draws is multiplied by its alpha already.
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            const { targets } = state;
            const density = Math.min(MOST_DENSE, window.devicePixelRatio);
            const wanted = icons.join('|');
            if (
                density !== state.density ||
                wanted !== state.icons ||
                state.hasResource !== (resource !== undefined)
            ) {
                turns.restart();
                Object.assign(state, { density, hasResource: resource !== undefined });
                const [width, height, orb, mist] = [
                    ...[BAR.width, BAR.height, ORB_SIZE, MIST_HEIGHT],
                ].map((side) => Math.round(side * density)) as [number, number, number, number];
                if (canvas.width !== width || canvas.height !== height)
                    Object.assign(canvas, { width, height });
                targets.health.resize(orb, orb);
                targets.resource.resize(orb, orb);
                targets.buttons.resize(width, mist);
                const scale = Math.min(MIST_DENSITY, density);
                targets.mist.resize(Math.round(BAR.width * scale), Math.round(MIST_HEIGHT * scale));
                if (wanted !== state.icons) {
                    state.icons = wanted;
                    paintSymbols(gl, state.symbols, icons);
                }
            }
            const parts = [
                () => drawOrb(targets.health, HEALTH_LOOK, health),
                () => {
                    targets.mist.begin();
                    const own = resource?.look.mist ?? NO_MIST;
                    getPass('mist', own, createMistShader)({ ...shared, ...sizeOf(targets.mist) });
                },
                () => drawButtons(shared),
                () => {
                    if (resource) drawOrb(targets.resource, resource.look, resource.uniforms);
                },
            ];
            const due = turns.take(seconds);
            for (const index of due) parts[index]?.();
            if (due.length > 0) compose();
        },
    };
}
