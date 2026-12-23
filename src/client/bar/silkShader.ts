/** Her ribbons as veils, one inside the other. */
export const VEILS_SHADER = /* glsl */ `
uniform float uWorn[6]; // how much of each is there
uniform float uSpin;

// Six veils of her ribbon silk, one inside the other. The widest goes first, and the last is a small thing in the middle.
// As her ribbons are, each lies between glowing and see-through: its light is added in full, and it hides half of what is behind.
vec3 veils(vec2 p) {
  float r = length(p), worn = 0.; for (int i = 0; i < 6; i++) worn += uWorn[i] / 6.;
  // What is always there: a faint aurora, deep in the glass.
  vec2 far = p * (1. - .25 * sqrt(max(0., 1. - r * r))) * turn(uTime * .03);
  float bend = fbm(vec3(far * 1.3, uTime * .06)), mist = fbm(vec3(far * 1.9 + bend * 1.8, uTime * .05 + 4.));
  float thread = pow(1. - abs(2. * mist - 1.), 6.);
  vec3 light = vec3(.012, .010, .040) + mix(vec3(.10, .13, .46), vec3(.42, .14, .40), ramp(.35, .65, bend)) * (mist * mist * .55 + thread * .22);
  light += vec3(.60, .56, 1.) * motes(p, .10, .07, .14) * .35;
  light += vec3(.62, .55, 1.) * exp(-r * r * 9.) * (.16 + uGain * .5);
  float before = 0., beside = 0.; // the threads of the veil around this one, and how much of it is there
  for (int i = 0; i < 6; i++) {
    float k = float(i), here = uWorn[i], gone = 1. - here;
    // One that leaves drifts outwards, and thins as it goes.
    float size = (.93 - k * .142) * (1. + .30 * gone * gone);
    vec2 q = p - .022 * vec2(sin(uTime * .37 + k * 2.1), cos(uTime * .31 + k * 1.7)) * (1. - k * .1);
    float l = length(q), a = atan(q.y, q.x) + uSpin * (mod(k, 2.) < .5 ? 1. : -.8) * .55;
    // It hangs in soft folds that sweep round, as a skirt does from above.
    float sweep = a + l * 1.5 * (mod(k, 2.) < .5 ? 1. : -1.), out_ = l / size;
    // No two folds are alike: they wander, and so does the hem.
    vec2 round_ = vec2(cos(sweep), sin(sweep));
    float fold = (noise(vec3(round_ * 1.7 + k * 7., uTime * .13)) - .5) * 2.2 + (noise(vec3(round_ * 4.2 + k * 3., uTime * .17 + 9.)) - .5) * 1.0;
    float hem = size * (1. + .10 * fold);
    float at = l / hem, gap = (hem - l), is = ramp(-.004, .030, gap);
    float loft = fold * ramp(.10, .95, out_);
    // Two gratings that hardly differ, as on her ribbons, and those of the veil around it. Where they cross, slow waves run.
    vec2 w = q * turn(k * .52 + uSpin * .12); w += .05 * vec2(loft, -loft);
    float warp = noise(vec3(w * 1.7 + k * 5., uTime * .09)) * 1.0 + .35 * noise(vec3(w * 4.1 + k, uTime * .11));
    float one = w.y * 46. + loft * 2.2, two = one + w.x * 5. + warp * 17. - uTime * .35 + k;
    float wave = .5 + .5 * cos(two - one), cross_ = .5 + .5 * cos((two - before) * .40);
    float water = pow(wave, 3.) * .80 + mix(.27, pow(cross_, 4.), beside) * (.55 + .16 * k);
    // Blue and purple by turns, so that neighbours can be told apart. Each still shimmers within its own.
    float turned = .5 + .5 * sin(loft * 1.7 + k * 1.15 + warp * 2.2 + uTime * .16);
    vec3 silk = mod(k, 2.) < .5 ? mix(vec3(.13, .42, 1.), vec3(.40, .66, 1.), turned) : mix(vec3(.60, .30, 1.), vec3(1., .42, .80), turned);
    // Sheer in the middle, and denser where it curves away.
    float curve = pow(clamp(at, 0., 1.), 3.);
    float dense = (.10 + .26 * curve + .14 * max(loft, 0.)) * is;
    float edge = exp(-pow((gap - .016) / .011, 2.)) + .30 * exp(-max(gap, 0.) * 17.) * is;
    float crease = exp(-pow((loft - .28) * 7., 2.)) + .6 * exp(-pow((loft + .30) * 8., 2.));
    vec3 c = silk * (water * (.13 + .20 * curve) + .022 + .20 * pow(max(loft, 0.), 2.) * curve + crease * .10 * curve) * is;
    c += mix(silk, vec3(.95, .92, 1.), .55) * edge * (.10 + .34 * pow(max(0., .30 + fold), 1.5)) * mix(1., .75, k / 5.);
    c += silk * exp(-max(at - 1., 0.) * 16.) * (1. - is) * .07;
    c *= 1. + uGain * .5 + gone * 1.2;
    // Its threads run on while it is out, and only show less, or the pattern of the next one would jump.
    float stays = here * here * (3. - 2. * here);
    before = two; beside = stays * is;
    light = light * (1. - dense * .75 * stays) + c * stays;
  }
  return light;
}
`;

/** Cloth in the mist. */
export const SHEETS_SHADER = /* glsl */ `
// Sheer cloth hanging in the air, blue and purple by turns, brightest at its hem.
vec3 sheets(vec2 p, float t) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 5; i++) {
    float k = float(i), y = 46. + k * 15. + sin(p.x * .013 + k * 2.1 + t * (.26 + .04 * k)) * 13. + sin(p.x * .031 - k + t * .17) * 5.;
    float below = y - p.y, fold = .5 + .5 * sin(p.x * .06 + k * 1.7 + sin(p.x * .017 + t * .3) * 3.);
    vec3 tint = mod(k, 2.) < .5 ? vec3(.30, .46, 1.) : vec3(.72, .36, 1.);
    sum += tint * (ramp(-1., 1.5, below) * exp(-max(0., below) * .040) * (.10 + .16 * fold) + exp(-below * below * .35) * (.16 + .34 * fold));
  }
  return sum;
}
`;
