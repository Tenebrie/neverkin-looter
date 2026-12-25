import { PRELUDE } from './barShader.ts';
import { GLASS } from './glassShader.ts';

const FROST = /* glsl */ `
// Barrier: frost from the rim inwards. It leaves the middle alone.
vec3 frost(vec2 p, vec3 c) {
  if (uShell < .003) return c;
  float r = length(p), a = atan(p.y, p.x); vec2 out_ = p / max(r, .001);
  float cloud = fbm(vec3(p * 3.2, uTime * .05)), needle = pow(1. - abs(2. * fbm(vec3(out_ * 9., r * 2.6)) - 1.), 6.);
  float is = ramp(1.0 - uShell * .52, 1.06, r + (cloud - .5) * .22 + needle * .05);
  float gleam = .75 + .25 * sin(a * 2. + uTime * .7);
  vec3 ice = mix(vec3(.09, .24, .50), vec3(.62, .88, 1.), cloud * .55 + needle * .65) * gleam;
  return mix(c, ice * .95 + c * .22, is * (.70 + .25 * needle));
}
`;

const MAIN = /* glsl */ `
void main() {
  vec2 p = (gl_FragCoord.xy / uSize * 2. - 1.) * EXTENT;
  float r = length(p), pixel = 2. * EXTENT / uSize.x;
  // The same everywhere and always, as anything else is seen as noise.
  float jitter = .5;
  float alarm = uLow * exp(-uBeats * 3.2), power = uPower;
  vec3 tint = uTint;
  // Inside is what it holds. On the ring around it is the same, mirrored, so that the metal carries its light.
  const float WIDE = .074;
  vec2 toward = p / max(r, .001), q = r < .995 ? p : toward * (.985 - max(0., r - 1.) * 2.6); float qr = length(q);
  vec3 lit = vec3(0.); float all = 0.;
  if (r < 1. + WIDE + .02) {
    vec3 inside = holds(q, jitter, pixel);
    inside *= 1. + uGain * .22 + uHit * .45;
    inside = frost(q, inside);
    vec3 done = glass(q, inside, tint);
    done += tint * uHit * .55 * pow(qr, 5.) + vec3(1., .06, .08) * alarm * .8 * pow(qr, 5.);
    done *= 1. - .45 * ramp(.93, .995, r);
    // The thick edge of the glass bends a bright thread of it round the rim.
    done += inside * exp(-pow((r - .976) * 80., 2.)) * .42;
    float s = (r - 1.) / WIDE, x = clamp(s * 2. - 1., -1., 1.);
    // A round ring of dark metal, which the ball sits in. Its inner side sees what it holds, and its outer side the world.
    vec3 round_ = normalize(vec3(toward * x, sqrt(max(0., 1. - x * x)) + .12)), lamp = normalize(vec3(-.46, .72, .52));
    float key = max(0., dot(round_, lamp)), spark = pow(max(0., dot(reflect(vec3(0., 0., -1.), round_), lamp)), 14.);
    float bounce = max(0., dot(round_, normalize(vec3(.45, -.80, .30))));
    float inner = ramp(.35, -.85, x), crest = 1. - x * x;
    vec3 alloy = uAlloy;
    float brushed = .90 + .20 * noise(vec3(toward * 3., r * 210.));
    vec3 metal = alloy * brushed * (.030 + .30 * key * key + .09 * bounce) + mix(alloy, vec3(1.), .35) * spark * .42;
    metal += mix(vec3(dot(inside, vec3(.33))), inside, 1.1) * alloy * (inner * 1.25 + crest * .30);
    // The ball shades it where they touch, most on the side away from the lamp.
    metal *= 1. - ramp(.30, .0, s) * (.35 + .25 * dot(toward, normalize(vec2(.54, -.84))));
    metal += tint * (uHit * .25 + alarm * .5) * (inner + crest) * .5;
    done = mix(done, metal, ramp(1. - pixel * .7, 1. + pixel * .7, r));
    lit = 1. - exp(-done * 1.8); lit = max(vec3(0.), mix(vec3(dot(lit, vec3(.3, .55, .15))), lit, 1.2));
    all = ramp(1. + WIDE + pixel * .7, 1. + WIDE - pixel * .7, r);
  }
  vec4 c = vec4(lit, 1.) * all;
  float halo = exp(-max(0., r - 1.09) * 15.) * (.02 + .10 * power + uHit * .18 + uGain * .08 + alarm * .5) * ramp(EXTENT, 1.12, r);
  // It stands out from the ground, so its shadow falls to the lower right.
  float below = length(p - vec2(.030, -.050));
  float shade = .72 * exp(-max(0., below - 1.07) * 13.) * ramp(EXTENT, 1.13, r);
  color = vec4(c.rgb + (1. - c.a) * tint * halo, c.a + (1. - c.a) * max(shade, halo * .5));
}
`;

/** A ball of glass in a ring of metal. `holds` is GLSL for what is in it, see `VesselLook.holds`. */
export const createOrbShader = (holds: string): string =>
    `${PRELUDE}
uniform float uHit, uGain, uShell, uLow, uBeats, uPower; // uBeats: how far it is into a heartbeat
uniform vec3 uTint, uAlloy;
const float EXTENT = 1.24;
${holds}${GLASS}${FROST}${MAIN}`;
