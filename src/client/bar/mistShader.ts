import { PRELUDE } from './barShader.ts';
import { BIG_BUTTON, BUTTON_COUNT } from './barLayout.ts';

/** What the mist and the buttons in it both go by. */
export const BUTTONS = /* glsl */ `
const int BUTTONS = ${BUTTON_COUNT}, BIG = ${BIG_BUTTON};
uniform float uHealth, uAmount, uHit; // how much there is of what the orbs hold, and a hit just taken
uniform vec4 uButtons[BUTTONS]; // where its middle is, half its width, and how much of it sleeps
uniform vec3 uHues[BUTTONS];
uniform float uLit[BUTTONS]; // the light around it when it is used
uniform float uSwish; // seconds since the last ultimate
uniform vec3 uSwishHue;
`;

const MIST = /* glsl */ `
// The mist between the orbs, 858 by 150. It drifts out of both, and what happens moves it.
vec4 mist(vec2 at) {
  vec2 p = at * vec2(858., 150.), q = p; float fromLeft = p.x - 98., fromRight = 760. - p.x, t = uTime;
  vec3 red = vec3(1., .20, .12), puff = vec3(0.);
  float ends = ramp(20., 90., fromLeft) * ramp(20., 90., fromRight);
  for (int i = 0; i < BUTTONS; i++) {
    if (uLit[i] <= 0.) continue;
    // Light around a pressed button, which only comes and goes: the mist stays as it is.
    float away = max(0., length(max(abs(p - uButtons[i].xy) - 17., 0.)) - 9.);
    puff += uHues[i] * uLit[i] * exp(-away / 11.);
  }
  // Several at once stay a colour, and never turn white.
  puff *= .55 / max(1., max(puff.r, max(puff.g, puff.b)) * .9); puff = max(vec3(0.), mix(vec3(dot(puff, vec3(.3, .55, .15))), puff, 1.35));
  // An ultimate sweeps the mist both ways, from the middle to the orbs.
  float side = abs(p.x - 429.), way = p.x < 429. ? -1. : 1., lead = 520. * (1. - exp(-uSwish * 1.6)), lasts = ramp(0., .07, uSwish) * ramp(1.9, .5, uSwish);
  float bow = side + 16. * pow((p.y - 62.) / 40., 2.) + 9. * sin(p.y * .07 + uSwish * 5.);
  float crest = exp(-pow((bow - lead) / 30., 2.)) * lasts, trail = ramp(lead + 10., lead - 60., bow) * ramp(lead - 300., lead - 40., bow) * lasts;
  q.x -= way * ramp(0., 40., side) * (crest * 46. + trail * 26.); q.y += way * crest * 10. * sin(side * .03);
  float wander = (noise(vec3(q.x * .016, t * .12, 3.)) - .5) * 44., rise = ramp(136., 66., p.y + wander) * ramp(2., 34., p.y);
  vec3 a = vec3((q.x - t * 13.) * .011, q.y * .021 - t * .05, t * .07), b = vec3((q.x + t * 13.) * .011 + 9., q.y * .021 - t * .05, t * .07 + 5.);
  float one = fbm(a + 1.3 * noise(a * 1.4)), two = fbm(b + 1.3 * noise(b * 1.4));
  float veinOne = pow(1. - abs(2. * one - 1.), 7.), veinTwo = pow(1. - abs(2. * two - 1.), 7.);
  float reachOne = exp(-max(0., fromLeft - 70.) / 190.) * uHealth, reachTwo = exp(-max(0., fromRight - 70.) / 190.) * uAmount;
  vec3 light = red * (ramp(.3, .8, one) * .42 + veinOne * .40) * reachOne + ownMist(q, two, veinTwo) * reachTwo;
  light += puff * (.45 + .35 * (one + two) * .5);
  // It catches the flash of the orb when health is lost, less the further away it is.
  light += vec3(1., .16, .13) * uHit * exp(-max(0., fromLeft - 70.) / 105.) * (.22 + .55 * one + .5 * veinOne);
  light += uSwishHue * (crest * (.22 + .55 * two + .5 * veinTwo) + trail * (.30 * two + .40 * veinOne));
  light *= rise * ends;
  float shade = rise * ends * (.40 + .42 * ramp(.25, .7, (one + two) * .5));
  return vec4(light, clamp(shade + dot(light, vec3(.3)), 0., 1.));
}
`;

/** The mist, whose far end is made of what the class spends, see `VesselLook.mist`. */
export const createMistShader = (own: string): string =>
    `${PRELUDE}${BUTTONS}${own}${MIST}
void main() { color = mist(gl_FragCoord.xy / uSize); }`;
