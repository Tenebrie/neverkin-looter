import { expect, it } from 'vitest';
import { createPass } from './glPass.ts';

const FLOAT = 1;
const FLOAT_VEC2 = 2;

/** As much of WebGL as a pass uses, which writes down what each uniform was set to. */
function setup(uniforms: readonly { name: string; type: number }[]) {
    const set: unknown[] = [];
    const write = (at: string, values: number[]) => set.push([at, [...values]]);
    const gl = {
        ...{ FLOAT, FLOAT_VEC2, FLOAT_VEC3: 3, FLOAT_VEC4: 4, INT: 5, SAMPLER_2D: 6 },
        ...{ createProgram: () => ({}), createShader: () => ({}), shaderSource() {} },
        ...{ compileShader() {}, attachShader() {}, linkProgram() {}, deleteShader() {} },
        ...{ LINK_STATUS: 7, ACTIVE_UNIFORMS: 8, useProgram() {}, drawArrays() {} },
        getProgramParameter: (_: unknown, what: number) => (what === 8 ? uniforms.length : true),
        getActiveUniform: (_: unknown, index: number) => uniforms[index],
        getUniformLocation: (_: unknown, name: string) => name,
        ...{ uniform1fv: write, uniform2fv: write },
    };
    const pass = createPass(gl as unknown as WebGL2RenderingContext, '');
    return { pass, set };
}

it('sets numbers, vectors and lists, also shorter ones than before', () => {
    const { pass, set } = setup([
        { name: 'uTime', type: FLOAT },
        { name: 'uSpots[0]', type: FLOAT_VEC2 },
    ]);
    pass({ uTime: 1, uSpots: [1, 2, 3, 4], uOther: 5 });
    pass({ uTime: 2, uSpots: [5, 6] });
    pass({ uSpots: [7, 8] });
    expect(set).toEqual([
        ['uTime', [1]],
        ['uSpots[0]', [1, 2, 3, 4]],
        ['uTime', [2]],
        ['uSpots[0]', [5, 6]],
        ['uSpots[0]', [7, 8]],
    ]);
});
