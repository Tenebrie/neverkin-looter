/** Tarot cards side by side, always facing whoever looks, before smoke in the mood of the hand. */
export const HAND_SHADER = /* glsl */ `
uniform vec4 uItems[5]; // how much of it is there, which card it is, how far along it burns, where it goes

// Shapes on the cards.
float circle(vec2 p, float r) { return length(p) - r; }
float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float glyph(vec2 p, float kind) {
  if (kind < .5) return max(circle(p + vec2(.01, 0.), .125), -circle(p - vec2(.065, .035), .11));
  if (kind < 1.5) {
    float d = min(box(p + vec2(0., .02), vec2(.062, .11)), box(p - vec2(0., .1), vec2(.095, .028)));
    for (int i = -1; i <= 1; i++) d = min(d, box(p - vec2(float(i) * .072, .138), vec2(.021, .024)));
    return max(d, -box(p + vec2(0., .1), vec2(.022, .04)));
  }
  float d = min(circle(p - vec2(0., .035), .105), box(p + vec2(0., .075), vec2(.056, .045)));
  return max(max(d, -circle(vec2(abs(p.x) - .044, p.y - .025), .03)), -box(p + vec2(0., .11), vec2(.008, .03)));
}
vec3 cardColor(float kind) { return kind < .5 ? vec3(.36, .55, 1.) : kind < 1.5 ? vec3(1., .5, .08) : vec3(.36, .85, .12); }

vec4 cards(vec2 p, float jitter) {
  vec3 light = vec3(0.);
  float r = length(p), total = 0.;
  vec3 mood = uMood;
  for (int i = 0; i < 5; i++) total += uItems[i].x;
  // Smoke, in the mood of the hand.
  float swirl = atan(p.y, p.x) + 2.2 / (r + .35) - uTime * .16;
  vec3 smoke = vec3(cos(swirl) * r * 2., sin(swirl) * r * 2., uTime * .12);
  float f = fbm(smoke + fbm(smoke * 1.4) * 1.3), wisp = pow(1. - abs(2. * f - 1.), 6.);
  vec3 violet = vec3(.34, .12, .72);
  light = vec3(.018, .01, .045) + violet * f * f * .62 + mix(violet, mood, .72) * wisp * (.34 + total * .11) * ramp(1.1, .2, r);
  light += mix(vec3(.62, .36, 1.), mood, .4) * exp(-r * r * 9.) * (.1 + total * .09 + uGain * .8);
  // As a hand is held: side by side, each facing whoever looks, and never edge on.
  for (int which = 0; which < 5; which++) {
    vec4 item = uItems[which];
    if (item.x < .01 && item.z <= 0.) continue;
    float a = item.w, k = float(which);
    vec2 middle = vec2(a * .335, .035 - a * a * .035 + .014 * sin(uTime * .9 + k * 1.9) + item.z * .16);
    vec2 hit = (p - middle) * turn(a * .085 + .02 * sin(uTime * .6 + k * 2.3));
    // A slight turn to and fro, which shows as light rather than as width.
    float sway = sin(uTime * .7 + k * 1.7); hit.x /= .97 + .03 * cos(uTime * .7 + k * 1.7);
    vec2 uv = hit / (.86 + .14 * item.x);
    uv /= .86; float edge = box(uv, vec2(.2, .3) - .03) - .03;
    float grain = noise(vec3(uv * 13., k * 5.)) * .55 + noise(vec3(uv * 31., k + 2.)) * .30 + noise(vec3(uv * 70., 4.)) * .15;
    float gone = item.z > 0. ? item.z * 1.25 : (1. - item.x) * 1.2;
    float stays = ramp(gone - .03, gone + .03, grain + .02);
    vec3 own = cardColor(item.y), hot = mix(own, vec3(1.), .72);
    float dim = 1.;
    float body = ramp(.012, -.008, edge) * stays;
    float g = glyph(uv, item.y);
    float flicker = 1. - .16 * step(.93, hash(vec3(floor(uTime * 14.), k, 3.)));
    vec3 ink = own * (.13 + .2 * ramp(.35, -.3, length(uv)));
    ink += mix(own, hot, .8) * ramp(.014, -.008, g) * .95 * flicker * (.92 + .08 * sway) + own * exp(-max(g, 0.) * 17.) * .75;
    ink += mix(own, hot, .5) * exp(-abs(edge + .012) * 120.) * .62;
    ink += (mix(own, hot, .5) * exp(-abs(grain - gone) * 22.) * 1.5 + own * exp(-abs(grain - gone) * 7.) * .5) * step(.01, gone);
    light = mix(light, ink * dim, body * .93);
    light += own * exp(-max(edge, 0.) * 13.) * (1. - body) * .2 * dim * stays;
  }
  return vec4(light, 1.);
}
`;
