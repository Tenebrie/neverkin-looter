/** A ball of glass, from -1 to 1, over what is under it. */
export const GLASS = /* glsl */ `
// Clear and smooth, and hardly there: it only makes the stuff look round.
vec3 glass(vec2 p, vec3 under, vec3 tint) {
  float r = length(p), z = sqrt(max(0., 1. - r * r)); vec3 n = vec3(p, z);
  vec3 c = under * mix(1., .30, pow(r, 4.5));
  // Light that came in at the top left gathers at the far side.
  float gather = max(0., dot(normalize(p + 1e-4), normalize(vec2(.50, -.78))));
  c += under * 1.5 * pow(gather, 4.) * ramp(.50, .88, r) * ramp(1., .90, r);
  c += tint * pow(r, 12.) * .10;
  float shine = max(0., dot(n, normalize(vec3(-.46, .66, .60))));
  c += vec3(1., .96, .92) * pow(shine, 7.) * .045;
  // The sky, bent into a crescent as only a ball bends it, and a fainter one from below.
  float way = dot(normalize(p + 1e-4), normalize(vec2(-.52, .85))), wander = .012 * sin(atan(p.y, p.x) * 3. + 1.);
  float sky = ramp(.62, .98, way) * ramp(.80, .90, r + wander) * ramp(.955, .925, r);
  float sea = ramp(.70, 1., -way) * ramp(.86, .93, r) * ramp(.965, .94, r);
  c += (vec3(.86, .90, 1.) * .55 + tint * .45) * sky * .17 + mix(tint, vec3(1.), .25) * sea * .10;
  return c;
}
`;
