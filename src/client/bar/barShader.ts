import { BAR, MIST_HEIGHT, ORB_SIZE } from './barLayout.ts';

/** Drawn in every pass: one triangle that covers all of it. */
export const VERTEX = /* glsl */ `#version 300 es
void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;

/** What every part of the bar is made with: the numbers it is given, and noise. */
export const PRELUDE = /* glsl */ `#version 300 es
precision highp float;
uniform float uTime;
uniform vec2 uSize; // of the part that is drawn, in pixels
uniform vec3 uMood; // the light of what the class spends
out vec4 color;
const float PI = 3.14159265;
const vec2 MIST = vec2(${BAR.width}, ${MIST_HEIGHT});
const float ORB = ${ORB_SIZE / 2}.; // from an end of the bar to the middle of the orb there

float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 3.) * .17; }
float ramp(float a, float b, float x) { return smoothstep(a, b, x); }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;
