/** Golden specks that rise through the mist. */
export const POLLEN_SHADER = /* glsl */ `
// Specks of pollen that rise and glimmer.
float pollen(vec2 p, float t) {
  float sum = 0.;
  for (int i = 0; i < 3; i++) {
    float k = float(i), size = 24. + k * 11.; vec2 c = p / size + vec2(k * 7.3 + sin(t * .2 + k) * .4, -t * (.24 - .05 * k)), id = floor(c);
    vec3 h = vec3(hash(vec3(id, k + 1.)), hash(vec3(id, k + 9.)), hash(vec3(id, k + 17.)));
    if (h.x > .5) continue;
    vec2 to = c - id - (.3 + .4 * h.yz + .12 * vec2(sin(t + h.x * 40.), cos(t * .8 + h.y * 40.)));
    float d = length(to) * size, glimmer = .5 + .5 * sin(t * 1.6 + h.z * 30.);
    sum += (exp(-d * d * .5) + exp(-d * .45) * .16 * ramp(.5, .3, length(to))) * (.3 + .7 * glimmer);
  }
  return sum;
}
`;
