import { VERTEX } from './barShader.ts';

/** The numbers a shader is given, by name. Vectors and arrays of them are flat lists. */
export type Uniforms = Readonly<Record<string, number | readonly number[]>>;

/** Draws a fragment shader on all of the current target. Uniforms it doesn't have are left out. */
export type Pass = (uniforms: Uniforms) => void;

function compile(gl: WebGL2RenderingContext, type: number, text: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('No shader');
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    return shader;
}

export function createPass(gl: WebGL2RenderingContext, fragment: string): Pass {
    const program = gl.createProgram();
    const shaders = [
        compile(gl, gl.VERTEX_SHADER, VERTEX),
        compile(gl, gl.FRAGMENT_SHADER, fragment),
    ];
    for (const shader of shaders) gl.attachShader(program, shader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
        throw new Error(
            shaders.map((shader) => gl.getShaderInfoLog(shader)).join('\n') ||
                `${gl.getProgramInfoLog(program)}`,
        );
    for (const shader of shaders) gl.deleteShader(shader);
    const setters: { name: string; set: (values: number[]) => void; values: number[] }[] = [];
    const count = Number(gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) ?? 0);
    for (let index = 0; index < count; index++) {
        const info = gl.getActiveUniform(program, index);
        if (!info) continue;
        const at = gl.getUniformLocation(program, info.name);
        const set = {
            [gl.FLOAT]: (values: number[]) => gl.uniform1fv(at, values),
            [gl.FLOAT_VEC2]: (values: number[]) => gl.uniform2fv(at, values),
            [gl.FLOAT_VEC3]: (values: number[]) => gl.uniform3fv(at, values),
            [gl.FLOAT_VEC4]: (values: number[]) => gl.uniform4fv(at, values),
            [gl.INT]: (values: number[]) => gl.uniform1iv(at, values),
            [gl.SAMPLER_2D]: (values: number[]) => gl.uniform1iv(at, values),
        }[info.type];
        // Arrays are called after their first element.
        if (set) setters.push({ name: info.name.replace('[0]', ''), set, values: [] });
    }
    return (uniforms) => {
        gl.useProgram(program);
        // The same arrays every time, and by index, as this runs hundreds of times a frame.
        for (let index = 0; index < setters.length; index++) {
            const setter = setters[index];
            const value = setter && uniforms[setter.name];
            if (!setter || value === undefined) continue;
            const { set, values } = setter;
            values.length = typeof value === 'number' ? 1 : value.length;
            for (let at = 0; at < values.length; at++)
                values[at] = typeof value === 'number' ? value : (value[at] ?? 0);
            set(values);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
}

/** A picture to draw on, which can then be drawn elsewhere. */
export interface Target {
    texture: WebGLTexture;
    width: number;
    height: number;
    /** Makes it as large as this, if it isn't, which clears it. */
    resize(width: number, height: number): void;
    /** Everything drawn after this goes here, on nothing. */
    begin(): void;
}

export function createTarget(gl: WebGL2RenderingContext): Target {
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    const target: Target = {
        texture,
        width: 0,
        height: 0,
        resize(width, height) {
            if (target.width === width && target.height === height) return;
            Object.assign(target, { width, height });
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(
                ...([gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0] as const),
                ...([gl.RGBA, gl.UNSIGNED_BYTE, null] as const),
            );
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
            gl.framebufferTexture2D(
                ...([gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0] as const),
                ...([gl.TEXTURE_2D, texture, 0] as const),
            );
        },
        begin() {
            gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
            gl.viewport(0, 0, target.width, target.height);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
        },
    };
    return target;
}
