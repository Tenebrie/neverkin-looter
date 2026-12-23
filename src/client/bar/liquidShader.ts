/**
 * Something that glows and flows, in a ball that is always full of it. What one has is awake, and the
 * rest is asleep. Gives `fill`, and `motes` that drift up through it. A `slow` below 1 is for something
 * thick.
 */
export const createLiquidShader = (slow: number) => /* glsl */ `
uniform float uLevel, uGhost, uTilt, uWave, uPoison;
const float SLOW = ${slow.toFixed(2)}, LOOK = .24;

// The camera looks down on it a little, so that a surface is an ellipse rather than a line.
const vec3 UP = vec3(0., cos(LOOK), -sin(LOOK)), TO = vec3(0., sin(LOOK), cos(LOOK));
vec3 onGlass(vec2 p) { return vec3(p.x, 0., 0.) + UP * p.y + TO * sqrt(max(0., 1. - dot(p, p))); }

struct Stuff { vec3 deep, main, hot; float scale, flow, thick, vein, beat; };

float surfaceAt(vec2 xz, float level) {
  return mix(-.92, 1., level) + .35 * ramp(.95, 1., level) - .3 * ramp(.04, 0., level) + uTilt * xz.x
    + (.011 + uWave * .040) * (sin(xz.x * 4.3 + uTime * 1.9 * SLOW) + sin(xz.y * 5.1 - uTime * 1.5 * SLOW + xz.x * 2.));
}

// The glass is always full of it. What one has is awake, and the rest is the same stuff asleep.
vec3 fill(vec2 p, Stuff s, float jitter) {
  vec3 at = onGlass(p), ray = refract(-TO, at, .82);
  const int STEPS = 32;
  float far = -2. * dot(at, ray), dt = far / float(STEPS), through = 1., meets = 1e3, veil = 0.;
  vec3 light = vec3(0.), top = vec3(0.);
  // Where one looks down on its surface. Worked out rather than stepped to, or it is grainy.
  if (at.y > surfaceAt(at.xz, uLevel)) {
    float above = 0.;
    for (int i = 1; i <= 12; i++) {
      float below = far * float(i) / 12.; vec3 q = at + ray * below;
      if (q.y < surfaceAt(q.xz, uLevel)) {
        for (int n = 0; n < 6; n++) { float mid = (above + below) * .5; q = at + ray * mid; if (q.y < surfaceAt(q.xz, uLevel)) below = mid; else above = mid; }
        meets = below; break;
      }
      above = below;
    }
    if (meets < far) {
      vec3 q = at + ray * meets;
      float ring = ramp(.60, 1., length(q.xz) / sqrt(max(.02, 1. - q.y * q.y)));
      float f = fbm(vec3(q.xz * 2.4, uTime * .16 * s.flow)), thread = pow(1. - abs(2. * f - 1.), 7.);
      veil = ramp(far, far * .62, meets); // it thins out towards the back
      top = veil * mix(s.main, s.hot, .2 + ring * .5) * (.10 + ring * ring * .55 + thread * .75);
    }
  }
  // Above the line one looks through the surface at what is lit behind it. That fades soon, or it would seem full to the top.
  float rise = max(0., at.y - surfaceAt(at.xz, uLevel)), seen = exp(-rise * rise * 60.) * .84 + .16 * exp(-rise * 6.);
  top *= seen; veil *= seen;
  bool passed = false;
  for (int i = 0; i < STEPS; i++) {
    float gone = dt * (float(i) + jitter);
    vec3 here = at + ray * gone, q = here * .97, w = q * s.scale;
    if (!passed && gone > meets) { light += through * top; through *= 1. - .45 * veil; passed = true; }
    w.xz *= turn(q.y * 1.3 + uTime * .13 * s.flow);
    w.y -= uTime * .22 * s.flow;
    float bend = noise(w * .8 + 11.);
    float f = fbm(w + vec3(bend, bend * 1.7, -bend) * 1.5);
    float vein = pow(1. - abs(2. * f - 1.), 9.), core = exp(-dot(q, q) * 2.6);
    vec3 deep = s.deep, main = s.main, hot = s.hot;
    if (uPoison > .001) {
      float sick = ramp(.12, -.12, p.y - mix(-.92, 1., uPoison) - (bend - .5) * .5);
      deep = mix(deep, vec3(.03, .09, .01), sick); main = mix(main, vec3(.30, .62, .06), sick); hot = mix(hot, vec3(.85, 1., .40), sick);
    }
    float body = ramp(.32, .72, f), depth = surfaceAt(here.xz, uLevel) - here.y;
    vec3 glow = mix(deep * .55, main, body * body * .5 + core * .22) * (.13 + core * (1.25 + s.beat * 1.1));
    glow += hot * vein * vein * s.vein * (.24 + core * 3.4 + s.beat * .9);
    glow += main * vein * s.vein * (.35 + core);
    float awake = ramp(-.015, .03, depth) * seen, late = ramp(-.03, .05, surfaceAt(here.xz, uGhost) - here.y + (f - .5) * .3) * (1. - awake);
    vec3 asleep = mix(vec3(dot(glow, vec3(.33))), glow, 1.15) * .15;
    // Light gathers just under the surface.
    vec3 lively = glow + mix(main, hot, .35) * (exp(-max(depth, 0.) * 13.) * .55 + exp(-max(depth, 0.) * 3.5) * .10) * step(uLevel, .985);
    glow = mix(asleep, lively, awake) + glow * late * .32;
    float a = (1. - exp(-s.thick * dt)) * mix(.55, 1., max(awake, late));
    light += through * a * glow; through *= 1. - a;
  }
  if (!passed && meets < far) { light += through * top; through *= 1. - .45 * veil; }
  light += through * s.deep * .25;
  // The line where it touches the glass, brighter where a thread reaches it.
  float line = at.y - surfaceAt(at.xz, uLevel);
  float along = noise(vec3(p.x * 3.2 - uTime * .25 * s.flow, uTime * .3 * s.flow, 3.));
  light += s.hot * (exp(-abs(line) * 62.) * (.35 + 1.1 * along * along) + exp(-abs(line) * 13.) * .17) * ramp(1.02, .88, abs(mix(-.92, 1., uLevel)));
  return light;
}

// Motes that drift up through it, on three depths.
float motes(vec2 p, float speed, float size, float amount) {
  float sum = 0.;
  for (int i = 0; i < 3; i++) {
    float z = float(i), scale = 4.5 + z * 2.2;
    vec2 q = p * scale + vec2(sin(uTime * .3 + z * 2. + p.y * 2.) * .5 + z * 7.3, -uTime * speed * (1. - z * .22));
    vec2 cell = floor(q); q = fract(q) - .5;
    float h = hash(vec3(cell, z));
    vec2 aside = (vec2(hash(vec3(cell, z + 5.)), hash(vec3(cell, z + 9.))) - .5) * .6;
    float wink = .55 + .45 * sin(uTime * (1. + h * 3.) + h * 40.);
    sum += step(1. - amount, h) * ramp(size * (1.3 - z * .3), 0., length(q - aside)) * wink;
  }
  return sum;
}
`;
