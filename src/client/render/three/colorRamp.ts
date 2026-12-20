import type { Node } from 'three/webgpu';
import { float } from 'three/tsl';

type Value = Node<'float'> | number;

const node = (value: Value) => (typeof value === 'number' ? float(value) : value);

/**
 * Goes smoothly from 0 to 1 as `value` goes from `from` to `to`. Unlike `smoothstep`, `from` may be
 * the larger one. Shader languages leave that undefined.
 */
export function ramp(from: Value, to: Value, value: Node<'float'>): Node<'float'> {
    const part = value
        .sub(node(from))
        .div(node(to).sub(node(from)))
        .clamp(0, 1);
    return part.mul(part).mul(part.mul(-2).add(3));
}
