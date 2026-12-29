import * as THREE from 'three/webgpu';

/** Whose slope from pixel to pixel is needed, and which only repeat or lie a little off outside of a triangle. */
const SLOPED: ReadonlySet<string> = new Set(['uv', 'position', 'normal']);

/** What three.js passes on from corners to pixels all goes through here, which its types don't know. */
type PassOn = (
    this: THREE.NodeBuilder,
    node: THREE.Node,
    name?: string | null,
    type?: string,
    interpolation?: string | null,
    sampling?: string | null,
) => unknown;
interface Wrapped {
    node?: Wrapped;
    isSubBuildNode?: boolean;
}
const builder = THREE.NodeBuilder.prototype as unknown as { getVaryingFromNode: PassOn };
const passOn = builder.getVaryingFromNode;

/**
 * Has every shader read what the corners of a triangle say only inside of it. Pixels on its edge are otherwise read at
 * their middle, which may lie outside, and in one that is seen nearly from its side, a colour or a glow there can be
 * thousands of times what any corner has. The bloom then made a white flash of it, for a single frame. Doing it here
 * is for all materials, also those of three.js. Call it before anything is drawn.
 */
export function readInsideTriangles(): void {
    builder.getVaryingFromNode = function (node, name, type, interpolation, sampling) {
        let from = (node as Wrapped).node;
        // Whatever is worked out at the corners comes wrapped.
        while (from?.isSubBuildNode) from = from.node;
        const attribute =
            from instanceof THREE.AttributeNode ? from.getAttributeName(this) : undefined;
        // Whole numbers aren't blended at all.
        const isWhole = /^[iu]/.test(type ?? '');
        if (name || interpolation || isWhole || SLOPED.has(attribute ?? ''))
            return passOn.call(this, node, name, type, interpolation, sampling);
        const { PERSPECTIVE } = THREE.InterpolationSamplingType;
        const { CENTROID } = THREE.InterpolationSamplingMode;
        return passOn.call(this, node, name, type, PERSPECTIVE, CENTROID);
    };
}
