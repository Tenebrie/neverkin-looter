import * as THREE from 'three/webgpu';
import {
    float,
    Fn,
    globalId,
    luminance,
    mix,
    smoothstep,
    texture,
    textureStore,
    uniform,
    vec2,
    vec4,
} from 'three/tsl';

// The same glow as three.js' `BloomNode`, in steps of one single pass instead of twelve passes. Firefox stops the game to clear
// away the encoders of old passes, the more often the more there are, see `scripts/measureTown.ts`. It needs WebGPU.

/** How far each size blurs, in its own pixels. Each size is half as large as the one before, and the first half the picture. */
const REACHES = [6, 10, 14, 18, 22];
/** How much each size adds, as far as `radius` is 0. With 1, the largest add the most. */
const SHARES = [1, 0.8, 0.6, 0.4, 0.2];
/** How far above the threshold something glows in full. */
const SOFTNESS = 0.01;
/** Pixels in each direction that the graphics card works on together. */
const GROUP = 8;

/**
 * What a pixel takes of its neighbours to one side, and of itself. Two neighbours are read at once, from in between, where
 * filtering mixes them as they should be.
 */
export function createBlurKernel(reach: number) {
    const sigma = reach / 3;
    const weightAt = (index: number) =>
        index < reach ? (0.39894 * Math.exp((-0.5 * index * index) / (sigma * sigma))) / sigma : 0;
    const sides = Array.from({ length: Math.ceil((reach - 1) / 2) }, (_, pair) => {
        const [near, far] = [pair * 2 + 1, pair * 2 + 2];
        const weight = weightAt(near) + weightAt(far);
        return { at: (near * weightAt(near) + far * weightAt(far)) / weight, weight };
    });
    return { middle: weightAt(0), sides };
}

/** How large each size is for a picture of this many pixels. */
export function listGlowSizes(width: number, height: number): { width: number; height: number }[] {
    const sizes: { width: number; height: number }[] = [];
    let [wide, high] = [width, height];
    for (let index = 0; index < REACHES.length; index++) {
        [wide, high] = [Math.max(1, Math.floor(wide / 2)), Math.max(1, Math.floor(high / 2))];
        sizes.push({ width: wide, height: high });
    }
    return sizes;
}

/** Whether this renderer can work it out. WebGL has no such steps. */
export const canComputeGlow = ({ backend }: THREE.WebGPURenderer): boolean =>
    backend instanceof THREE.WebGPUBackend;

type Read = (at: THREE.Node<'vec2'>) => THREE.Node<'vec4'>;

/** A texture of the glow, and how to write each of its pixels, given where that is from 0 to 1. */
function createSheet() {
    const sheet = new THREE.StorageTexture(1, 1);
    sheet.type = THREE.HalfFloatType;
    sheet.generateMipmaps = false;
    const size = uniform(new THREE.Vector2(1, 1));
    const pixel = uniform(new THREE.Vector2(1, 1));
    const steps: THREE.ComputeNode[] = [];
    return {
        texture: sheet,
        /** The size of a pixel, where the sheet is 1 wide and high. */
        pixel,
        read: ((at) => texture(sheet, at).level(float(0))) as Read,
        write(color: Read): THREE.ComputeNode {
            const step = Fn(() => {
                const spot = globalId.xy;
                textureStore(sheet, spot, color(vec2(spot).add(0.5).div(size))).toWriteOnly();
            })().computeKernel([GROUP, GROUP, 1]);
            steps.push(step);
            return step;
        },
        resize({ width, height }: { width: number; height: number }): void {
            if (size.value.x === width && size.value.y === height) return;
            sheet.setSize(width, height, 1);
            size.value.set(width, height);
            pixel.value.set(1 / width, 1 / height);
            for (const step of steps)
                step.dispatchSize = [Math.ceil(width / GROUP), Math.ceil(height / GROUP), 1];
        },
    };
}

/** Works out the glow of a picture, right after that was drawn. */
export class ComputedGlow extends THREE.Node<'vec4'> {
    static get type() {
        return 'ComputedGlow';
    }
    readonly strength: THREE.UniformNode<'float', number>;
    readonly radius: THREE.UniformNode<'float', number>;
    readonly threshold: THREE.UniformNode<'float', number>;
    /** Named, as three.js then draws the picture before this. */
    readonly picture: THREE.Node<'vec4'>;
    private readonly sheets = REACHES.map(() => ({ aside: createSheet(), done: createSheet() }));
    private readonly bright = createSheet();
    /** Always the same list, as three.js keeps what it knows of a pass by it. */
    private readonly steps: THREE.ComputeNode[];
    private readonly size = new THREE.Vector2();

    constructor(
        picture: THREE.TextureNode<'vec4'>,
        /** The brightest that counts, so that the glow stays finite. */
        brightest: number,
        strength: number,
        radius: number,
        threshold: number,
    ) {
        super('vec4');
        this.picture = picture;
        this.strength = uniform(strength);
        this.radius = uniform(radius);
        this.threshold = uniform(threshold);
        this.updateBeforeType = THREE.NodeUpdateType.FRAME;

        const shine = this.bright.write((at) => {
            const seen = picture.sample(at).level(float(0)).max(0).min(brightest);
            const above = this.threshold.add(SOFTNESS);
            return seen.mul(smoothstep(this.threshold, above, luminance(seen.rgb)));
        });
        let from = this.bright;
        const blurs = this.sheets.flatMap(({ aside, done }, index) => {
            const { middle, sides } = createBlurKernel(REACHES[index] ?? 1);
            const blur = (read: Read, way: THREE.Node<'vec2'>): Read => {
                return (at) => {
                    const sum = read(at).rgb.mul(middle).toVar();
                    for (const { at: far, weight } of sides) {
                        const off = way.mul(far);
                        sum.addAssign(
                            read(at.add(off))
                                .rgb.add(read(at.sub(off)).rgb)
                                .mul(weight),
                        );
                    }
                    return vec4(sum, 1);
                };
            };
            const steps = [
                aside.write(blur(from.read, vec2(aside.pixel.x, 0))),
                done.write(blur(aside.read, vec2(0, done.pixel.y))),
            ];
            from = done;
            return steps;
        });
        const mixed = this.output.write((at) => {
            const parts = this.sheets.map(({ done }, index) => {
                const share = SHARES[index] ?? 0;
                return done.read(at).mul(mix(float(share), float(1.2 - share), this.radius));
            });
            return parts.reduce((sum, part) => sum.add(part)).mul(this.strength);
        });
        this.steps = [shine, ...blurs, mixed];
    }

    /** The first sheet is free again by then. */
    private get output() {
        const [first] = this.sheets;
        if (!first) throw new Error('A glow has at least one size');
        return first.aside;
    }

    override updateBefore({ renderer }: THREE.NodeFrame): undefined {
        if (!renderer) return;
        const { x, y } = renderer.getDrawingBufferSize(this.size);
        for (const [index, size] of listGlowSizes(x, y).entries()) {
            if (index === 0) this.bright.resize(size);
            this.sheets[index]?.aside.resize(size);
            this.sheets[index]?.done.resize(size);
        }
        void renderer.compute(this.steps);
    }

    override setup(): THREE.Node {
        return texture(this.output.texture);
    }
}
