import { PRELUDE } from '../bar/barShader.ts';

/** The most things that can lie in one surface, and the most texts that stars stay away from. */
export const MOST_SPOTS = 32;
export const MOST_CALM = 32;

/** What can be painted into a surface. */
export const SPOTS = { swipe: 1, rule: 2, button: 3 } as const;

/**
 * Paint with flakes in it, on canvas: broad strokes that wear out through the weave, and swipes under
 * whatever lies in it, dragged along by the same brush. All lengths are in CSS pixels.
 */
export const PAINT_SHADER = `${PRELUDE}
uniform vec2 uAt, uHalf, uHand; // its middle from the bottom left, half its size, and the pointer from its middle
uniform float uScale, uSeed, uAge, uReach;
uniform vec3 uHue;
uniform vec4 uCalm[${MOST_CALM}], uSpot[${MOST_SPOTS}], uSpotHue[${MOST_SPOTS}];
uniform vec4 uSpotClip[${MOST_SPOTS}]; // how low and how high each can be seen, and how softly it ends at either
uniform vec3 uRoll; // how low and how high the list in it goes, and how far that is scrolled
uniform int uCalmCount, uSpotCount;
const vec3 LAMP = vec3(-.459, .719, .519);
const vec3 EYE = vec3(0., 0., -1.);
const float SLANT = .35; // of the swipes, in radians
const float METAL = .69, GLITTER = .2, FADE = .9, ODD = .26, TONE = .5, GLOW = .16;

/** Adds one layer of broad strokes: how much it covers, which way it leans, its lightness and streaks. */
void addStrokes(vec2 p, float layer, float weave, float blot, inout float cover, inout vec2 slope, inout float tone, inout float streak) {
  vec2 b = uHalf;
  float n = clamp(floor(b.y * 2. / 165. + .5), 2., 6.), pitch = 2. * b.y / n;
  for (float f = 0.; f < n; f++) {
    float s = uSeed * 7. + f * 3.7 + layer * 19., way = mod(f + layer, 2.) < .5 ? 1. : -1.;
    float reach = b.x + (78. + 60. * hash(vec3(s, 1., 1.)) + (1. - layer) * 44. + mix(10., 88., FADE)) * uReach;
    float x = p.x * way, along = x / reach, lean = (hash(vec3(s, 8., 2.)) - .5) * .10, arc = (hash(vec3(s, 2., 1.)) - .5) * 44.;
    float middle = b.y - pitch * (f + .5) + arc * (along * along - .35) + (hash(vec3(s, 4., 4.)) - .5) * 14. + (1. - layer) * (hash(vec3(s, 6., 1.)) - .5) * 30.;
    float v = (p.y - middle - x * way * lean) / (pitch * .74);
    if (abs(v) > 1.3) continue;
    float broad = noise(vec3(v * 3.2 + s * 5., x * .0022, s)), clump = noise(vec3(v * 6. + s * 3., x * .0028, s + 5.)), fine = noise(vec3(v * 24. + s * 11., x * .004, s));
    // How much paint is left on the brush here: it takes hold slowly, and wears out slowly.
    float wear = mix(30., 250., FADE) * uReach;
    float sweep = mix(-reach * 1.2, reach * 1.7, clamp((uAge - layer * .16) * 1.9 - f * .26, 0., 1.));
    float last = min(reach + (70. * (broad - .5) + 110. * (clump - .5)) * uReach, sweep);
    float load = min(ramp(-reach - 30. * uReach, -reach + wear * .55, x + 50. * uReach * (clump - .5)), 1. - ramp(last - wear, last + 20., x));
    load *= 1. - ramp(mix(.96, .62, FADE * .6), 1.16, abs(v) + .16 * (noise(vec3(x * .010, s, 2.)) - .5));
    // It stays in the grain of the canvas last, and on the bristles that held the most.
    float tooth = weave * .42 + fine * .26 + clump * .20 + blot * .12;
    float on = ramp(tooth - .16, tooth + .20, load * 1.22 - .10) * ramp(0., .30, load);
    if (on <= .002) continue;
    const float STEP = .02;
    float nextClump = noise(vec3((v + STEP) * 6. + s * 3., x * .0028, s + 5.)), nextFine = noise(vec3((v + STEP) * 24. + s * 11., x * .004, s));
    float ridge = ((nextClump - clump) * 1.1 + (nextFine - fine) * .42) / STEP * .085 * mix(.20, 1., 1. - ramp(.35, 1., load));
    slope = mix(slope, vec2((weave - .5) * .9 * (1. - load), -ridge + (weave - .5) * .35), on);
    tone = mix(tone, .6 * broad + .4 * hash(vec3(s, 9., 9.)), on);
    streak = mix(streak, ramp(.62, .92, fine * .45 + clump * .6), on);
    cover = max(cover, on);
  }
}

/** Paints a swipe under something, whose bristles all go the same way. */
vec3 addSwipe(vec3 top, vec2 q, vec2 h, vec3 own, float held, float handOn) {
  float past = max(abs(q.x) - h.x, abs(q.y) - h.y), seed = fract(h.x * .0137 + h.y * .0071);
  float way = SLANT + .06 * (seed - .5);
  vec2 dir = vec2(cos(way), sin(way));
  float along = dot(q, dir), across = dot(q, vec2(-dir.y, dir.x));
  float wide = clamp(min(h.x, h.y) * .62, 13., 40.), row = (across + (noise(vec3(along * .02, seed * 31., 1.)) - .5) * 7.) / wide + seed;
  float inside = abs(fract(row) - .5) * 2., one = hash(vec3(floor(row), seed * 53., 4.));
  float hair = noise(vec3(along * .013, across * .34, seed * 19.)), clump = noise(vec3(along * .022, across * .10, seed * 23.));
  float on = ramp(4.5, -6.5, past + (hair - .5) * 15. + (clump - .5) * 10. + (one - .5) * 9.);
  on *= 1. - .42 * ramp(.72, 1., inside) * (.4 + .6 * hair);
  float shine = .60 + .62 * hair + .26 * (one - .5) + .22 * ramp(1., .1, inside) * clump;
  vec2 far = q / (h + 3.);
  float light = dot(own, vec3(.3, .55, .15));
  // Pale paint is thinned, so that light text can be read on any.
  vec3 pigment = mix(vec3(light), own, .88) * min(1., .55 / light);
  vec3 body = (pigment * (.115 + .25 * exp(-dot(far, far) * 1.1)) + vec3(.016)) * (.72 + 1.15 * held);
  return mix(top, body * shine * (.8 + .5 * handOn), on * .93);
}

/** Paints one thin stroke that runs dry to the right. */
vec3 addRule(vec3 top, vec2 q, vec2 h, vec3 own) {
  // Its bristles go by where it is itself, or they would swarm as it scrolls.
  vec2 p = q + h;
  float hairs = noise(vec3(p.x * .011, p.y * .27, uSeed + 2.)), drag = noise(vec3(p.x * .020, p.y * .070, uSeed + 4.));
  float along = (q.x + h.x) / (2. * h.x), thick = h.y * (1. + .5 * (drag - .5));
  float on = ramp(thick + .8, thick - 1.2, abs(q.y + (noise(vec3(p.x * .02, uSeed, 9.)) - .5) * h.y * .7)) * ramp(-.01, .012, along + (hairs - .5) * .012);
  on *= ramp(0., .30, 1.02 - along - (.55 * hairs + .45 * noise(vec3(p.x * .05, p.y * .9, 7.))) * along * 1.15);
  return mix(top, own * (.20 + .34 * (1. - along)) * (.7 + .6 * hairs), on * .92);
}

// Paints a thick bar of pale paint for the one thing to press: it stands out of the surface, and is lit from above.
// Pointed at, it stands out a little further and catches more light, and while it is pressed it lies flat.
vec3 addButton(vec3 top, vec2 q, vec2 h, vec3 own, float held) {
  float hair = noise(vec3(q.x * .012, q.y * .46, uSeed + 3.)), broad = noise(vec3(q.x * .017, q.y * .13, uSeed + 8.));
  const float ROUND = 6.;
  float push = ramp(.5, .95, held), lift = ramp(0., .4, held) * (1. - push);
  vec2 d = abs(q) - h + ROUND, under = abs(q + vec2(0., 4. + 3. * lift - 3. * push)) - h + ROUND;
  float past = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - ROUND;
  // The brush was put down on the left, and lifted on the right.
  past += (hair - .4) * mix(1.5, q.x > 0. ? 7. : 4., ramp(h.x - 26., h.x, abs(q.x)));
  float shade = ramp(10., -4., length(max(under, 0.)) + min(max(under.x, under.y), 0.) - ROUND);
  float rim = ramp(-5., -.5, past), high = q.y / h.y;
  vec3 body = own * (.84 + .34 * hair + .22 * broad + .10 * high) * (1. + rim * (high > 0. ? .30 : -.45)) * (1. - .3 * push);
  body = mix(body, vec3(1.25, 1.12, .86), .16 * lift);
  vec3 around = top * (1. - .7 * shade) + own * exp(-max(past, 0.) / 4.) * ramp(16., 4., past) * .16 * lift;
  return mix(around, body, ramp(.8, -.8, past));
}

/** Flakes, each lying at an angle of its own, so that they light up one by one. They gather as stars do. */
vec3 addStars(vec2 page, vec2 p, vec2 lean, float hand, vec3 HAND) {
  float clear_ = 1.;
  for (int i = 0; i < uCalmCount; i++) {
    vec2 far = abs(page - uCalm[i].xy) - uCalm[i].zw;
    clear_ = min(clear_, ramp(3., 16., max(far.x, far.y)));
  }
  float drift = ramp(.42, .80, fbm(vec3(p * vec2(.0055, .011) + uSeed * 5., 2.)) + .10 * (noise(vec3(p * .03, 5.)) - .5));
  vec3 stars = mix(vec3(.5, .5, .8), uHue, .6) * drift * drift * .045 * (.5 + GLITTER);
  if (clear_ <= 0.) return stars;
  for (int l = 0; l < 3; l++) {
    float size = l == 0 ? 2.6 : l == 1 ? 5.5 : 17., f = float(l) * 7. + uSeed;
    vec2 cell = floor(p / size);
    if (hash(vec3(cell + 200., f)) > (l == 2 ? .03 + .13 * drift * drift : .07 + .55 * drift * drift) * GLITTER) continue;
    vec2 at = (cell + .25 + .5 * vec2(hash(vec3(cell + 50., f + 1.)), hash(vec3(cell + 90., f + 2.)))) * size;
    float turned = hash(vec3(cell + 10., f + 3.)) * 2. * PI, tilt = .55 * sqrt(hash(vec3(cell + 70., f + 4.)));
    vec3 seen = reflect(EYE, normalize(vec3(cos(turned) * tilt + sin(uTime * .23) * .05, sin(turned) * tilt, 1.) + vec3(lean * .35, 0.)));
    float lit = pow(max(0., dot(seen, LAMP)), 12.) * 1.9 + pow(max(0., dot(seen, HAND)), 14.) * hand * 4.5 + .10;
    float kind = hash(vec3(cell + 30., f + 5.));
    vec3 own = kind < .55 ? mix(vec3(1.), uHue, .30) : kind < .88 ? mix(vec3(.9), uHue, .85) : vec3(1., .80, .52);
    float blink = .5 + .5 * sin(uTime * mix(.32, .75, hash(vec3(cell + 130., f + 6.))) + hash(vec3(cell + 170., f + 8.)) * 2. * PI);
    lit *= mix(.12, 1.35, blink * blink) * clear_;
    stars += own * ramp(l == 2 ? 1.25 : l == 1 ? .95 : .8, .15, length(p - at)) * lit * (l == 2 ? 2.6 : l == 1 ? 1.3 : .75);
    vec2 ray = abs(p - at);
    if (l == 2) stars += own * lit * .55 * exp(-min(ray.x, ray.y) * 2.4) * exp(-max(ray.x, ray.y) * .38);
  }
  return stars;
}

void main() {
  vec2 p = gl_FragCoord.xy / uScale - uAt, b = uHalf;
  // The pointer is a lamp too, a hand's breadth above the page.
  vec3 toHand = vec3(uHand - p, 150.), HAND = normalize(toHand);
  float hand = GLOW / (1. + pow(length(toHand.xy) / 230., 2.));
  // What scrolls takes the canvas under it and the flakes along, as if all of it were one long sheet.
  bool isRolled = p.y > uRoll.x && p.y < uRoll.y;
  vec2 sheet = p - vec2(0., isRolled ? uRoll.z : 0.);
  float weave = .5 + .75 * (noise(vec3(sheet * vec2(.17, .30), 7.)) - .5) + .55 * (noise(vec3(sheet * vec2(.42, .62), 4.)) - .5);
  float blot = noise(vec3(sheet * .021 + uSeed, 3.));
  float cover = 0., under = 0., tone = 0., streak = 0., unused = 0.;
  vec2 slope = vec2(0.), slopeUnder = vec2(0.);
  addStrokes(p, 0., weave, blot, under, slopeUnder, unused, unused);
  addStrokes(p, 1., weave, blot, cover, slope, tone, streak);
  vec3 N = normalize(vec3(mix(slopeUnder, slope, cover), 1.)), r = reflect(EYE, N);
  float lampOn = max(0., dot(N, LAMP)), handOn = max(0., dot(N, HAND)) * hand;
  // Badly mixed: some of it dried matt, some stayed glossy, and streaks of pigment never got stirred in.
  float gloss = ramp(.35, .75, blot);
  float wet = (pow(max(0., dot(r, LAMP)), 9.) * .05 + pow(max(0., dot(r, HAND)), 14.) * hand * .35) * mix(.25, 1.7, gloss) * (.25 + METAL * .5);
  vec3 top = mix(vec3(.013, .012, .024), uHue * .05, .2 + .45 * tone) + uHue * streak * .080 * ODD;
  top += mix(vec3(.050, .050, .085), uHue * .10, .45) * TONE * (.72 + .55 * tone);
  top *= .45 + 1.2 * lampOn * lampOn + handOn * 2.2;
  vec3 low = mix(vec3(.10, .10, .14), uHue, .62) * .13 * (.4 + 1.6 * lampOn * lampOn + handOn * 2.4);
  for (int i = 0; i < uSpotCount; i++) {
    vec2 h = uSpot[i].zw, q = p - uSpot[i].xy;
    if (max(abs(q.x) - h.x, abs(q.y) - h.y) > 24. || p.y < uSpotClip[i].x || p.y > uSpotClip[i].y) continue;
    float held = fract(uSpotHue[i].w);
    vec3 own = uSpotHue[i].rgb;
    vec3 painted = uSpotHue[i].w < 2. ? addSwipe(top, q, h, own, held, handOn) : uSpotHue[i].w < 3. ? addRule(top, q, h, own) : addButton(top, q, h, own, held);
    vec4 clip = uSpotClip[i];
    top = mix(top, painted, ramp(clip.x, clip.x + clip.z + .01, p.y) * ramp(clip.y, clip.y - clip.w - .01, p.y));
  }
  float all = max(cover, under * .90);
  vec3 c = mix(low * under, top, cover) + vec3(.55, .53, .66) * wet * all;
  if (all > .01) c += addStars(p, sheet, N.xy, hand, HAND) * all * (isRolled ? ramp(uRoll.x, uRoll.x + 20., p.y) * ramp(uRoll.y, uRoll.y - 20., p.y) : 1.);
  // Its shadow.
  vec2 past = abs(p - vec2(5., -9.)) - b + 30.;
  float around = max(max(past.x, past.y), (past.x + past.y + 18.) * .7071);
  float shade = exp(-max(0., around) / 26.) * ramp(110., 20., around) * .22 * min(1., uAge * 2.);
  color = vec4(1. - exp(-c * 1.9), max(max(cover * .965, under * .86), shade));
}`;
