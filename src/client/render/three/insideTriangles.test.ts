import { attribute, varying } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { readInsideTriangles } from './insideTriangles.ts';

interface Passed {
    interpolationType: string | null;
    interpolationSampling: string | null;
}

/** How three.js would pass this on to the pixels of a triangle. */
function passOn(node: unknown, name: string | null, type: string): Passed {
    const builder = Object.create(THREE.NodeBuilder.prototype) as Record<string, unknown>;
    Object.assign(builder, {
        varyings: [],
        getDataFromNode: () => ({}),
        getSubBuildProperty: () => 'varying',
        registerDeclaration: () => {},
    });
    const pass = builder.getVaryingFromNode as (...given: unknown[]) => Passed;
    return pass.call(builder, node, name, type, null, null);
}

it('reads colours and whatever else corners say only inside of a triangle, also if called twice', () => {
    readInsideTriangles();
    readInsideTriangles();
    const inside = { interpolationType: 'perspective', interpolationSampling: 'centroid' };
    const usual = { interpolationType: null, interpolationSampling: null };
    const color = varying(attribute('color', 'vec3'));
    expect(passOn(color, null, 'vec3')).toMatchObject(inside);
    expect(passOn(varying(attribute('glow', 'float').mul(2)), null, 'float')).toMatchObject(inside);
    // Pictures and flat faces are worked out from how these change from pixel to pixel.
    expect(passOn(varying(attribute('uv', 'vec2')), null, 'vec2')).toMatchObject(usual);
    expect(passOn(color, 'v_positionView', 'vec3')).toMatchObject(usual);
    expect(passOn(varying(attribute('index', 'uint')), null, 'uint')).toMatchObject(usual);
});
