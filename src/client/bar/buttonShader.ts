import { PRELUDE } from './barShader.ts';
import { GLASS } from './glassShader.ts';
import { BUTTONS } from './mistShader.ts';

const BUTTON = /* glsl */ `
uniform int uWhich; // the button to draw
uniform vec4 uMoments[BUTTONS]; // just pressed, ready to spend, just awake, and how far it is pushed down
uniform vec3 uLights[BUTTONS];
uniform sampler2D uSymbols; // beside each other: sharp, soft and as a glow
uniform sampler2D uMist; // as drawn behind them

// The buttons, which are made as the orbs are, under the same lamp, and lit by the orbs beside them.
float formOf(vec2 p, bool isRound) {
  if (isRound) return length(p) - 1.;
  vec2 a = abs(p); return max(max(a.x, a.y) - 1., (a.x + a.y - 1.70) * .7071);
}
vec3 symbolAt(vec2 p, float part) {
  vec2 uv = p / part * .5 + .5; if (uv.x < -.3 || uv.x > 1.3 || uv.y < -.3 || uv.y > 1.3) return vec3(0.);
  // Each has a margin around it, for its glow.
  uv = (uv + .3) / 1.6; return textureLod(uSymbols, vec2((float(uWhich) + uv.x) / float(BUTTONS), 1. - uv.y), .3).rgb;
}
vec4 button(vec2 at) {
  vec4 place = uButtons[uWhich], moment = uMoments[uWhich]; float half_ = place.z * (1. - .035 * moment.w);
  vec2 p = (at - place.xy) / half_; if (max(abs(p.x), abs(p.y)) > 1.5) return vec4(0.);
  bool isRound = uWhich == BIG; vec3 hue = uHues[uWhich], light = mix(uLights[uWhich], hue, .34);
  float pixel = 858. / uSize.x / half_, d = formOf(p, isRound), wide = isRound ? .15 : .17;
  vec2 e = vec2(.004, 0.), out_ = normalize(vec2(formOf(p + e.xy, isRound) - formOf(p - e.xy, isRound), formOf(p + e.yx, isRound) - formOf(p - e.yx, isRound)) + 1e-5);
  vec3 lamp = normalize(vec3(-.46, .72, .52));
  float awake = ramp(-.02, .02, (1. - 2. * place.w) - p.y / (1. - wide)); if (place.w <= 0.) awake = 1.;
  // A little of the light of both orbs, which ends at the ultimate. That of health is warm rather than red, as red would say that a skill can't be used.
  float fromLeft = ramp(410., 150., at.x), fromRight = ramp(448., 708., at.x);
  vec3 warm = (vec3(.95, .50, .32) * (.15 + .30 * uHealth) + vec3(1., .26, .16) * uHit * .55) * fromLeft * fromLeft, own = uMood * (.10 + .38 * uAmount) * fromRight * fromRight;
  vec3 done;
  vec3 alloy = mix(vec3(.50, .47, .55), hue, .10);
  // It stands up out of its rim, and only sinks into it when it is pushed down.
  float sunk = moment.w, up = 1. - sunk;
  if (d < -wide) {
    float part = isRound ? .54 : .56;
    // The well lies deeper than its rim, which throws a shadow into it.
    vec2 q = p; float dome = sqrt(max(0., 1. - dot(p, p)));
    if (isRound) q *= 1.10 - .16 * dome;
    vec3 symbol = symbolAt(q, part);
    float shadow = ramp(-.16, .10, formOf(p + lamp.xy * vec2(.20, .24), isRound) + wide);
      float haze = fbm(vec3(q * 1.5 + float(uWhich) * 5., uTime * .06));
      vec3 floor_ = vec3(.020, .018, .030) + hue * (.03 + .16 * haze * haze + .16 * exp(-dot(q, q) * 2.2) + .50 * symbol.b) * awake;
      floor_ *= 1. - shadow * .80 * sunk;
      // Standing up, its face is a little round, and its edge falls off towards the rim.
      float brink = ramp(-.17, .0, d + wide); vec3 n = normalize(vec3(p * .20 + out_ * brink * 1.1, 1.));
      float key = max(0., dot(n, lamp)); vec3 body = alloy * (.012 + .075 * key * key * key) + alloy * brink * pow(key, 5.) * .62;
      body += (warm * max(0., -n.x) + own * max(0., n.x)) * .35 * brink;
      floor_ = floor_ * mix(.62, 1., sunk) * (1. - .35 * brink * up * ramp(.62, .40, key)) + (body + hue * awake * (.012 + .05 * key * key + .10 * brink * key)) * up;
      // The symbol stands off the floor, so it shades it when it is dark, and lights it when it is awake.
      float under = symbolAt(q + vec2(-.05, .07), part).g;
      floor_ *= 1. - under * .5 * (1. - awake);
      vec3 dark = vec3(.075, .070, .095) * (.7 + .6 * ramp(-.6, .6, p.y - p.x));
      done = mix(floor_, mix(dark, light * (.72 + .30 * symbol.g), awake), symbol.r);
      if (isRound) done = glass(p / (1. - wide) * .985, done, hue * .6);
    // The line up to which it is awake.
    if (place.w > 0.) done += mix(hue, light, .6) * exp(-pow((p.y / (1. - wide) - (1. - 2. * place.w)) * half_ * 1.1, 2.)) * ramp(wide * .3, wide * 1.6, -d - wide * .6) * 1.3;
    done += hue * moment.z * .55;
  } else {
    float x = clamp((d + wide) / wide * 2. - 1., -1., 1.); vec3 n;
    // A round ring as the orbs have, or a frame with a flat face and two edges.
    // Pushed down, its inner side falls into the well. Otherwise it climbs all the way to the face.
    float climb = mix(x * .5 + .5, x, sunk);
    if (isRound) n = normalize(vec3(out_ * climb, sqrt(max(0., 1. - climb * climb)) + .12));
    else n = normalize(vec3(out_ * (x < -.30 ? mix(.55, -1., sunk) : x > .45 ? 1. : 0.), .75));
    float key = max(0., dot(n, lamp)), spark = pow(max(0., dot(reflect(vec3(0., 0., -1.), n), lamp)), 14.), bounce = max(0., dot(n, normalize(vec3(.45, -.80, .30))));
    float inner = ramp(.35, -.85, x), brushed = .88 + .24 * noise(vec3(p * vec2(3., 3.) + float(uWhich) * 7., d * 60.));
    done = alloy * brushed * (.030 + .30 * key * key + .09 * bounce) + mix(alloy, vec3(1.), .35) * spark * .36;
    done += (warm * max(0., dot(n, normalize(vec3(-1., .15, .25)))) + own * max(0., dot(n, normalize(vec3(1., .15, .25))))) * .50;
    done += hue * inner * (.10 + .42) * awake * mix(.40, 1., sunk) + hue * (moment.y * (.55 + .6 * inner) + moment.z * .4);
    // Creases where it meets the well.
    done *= 1. - .55 * ramp(.10, .0, (d + wide) / wide);
  }
  // A fine dark seam where the rim holds what is in it.
  done *= mix(.22, 1., ramp(pixel * .3, pixel * 1.9, abs(d + wide)));
  done = 1. - exp(-done * 1.8); done = max(vec3(0.), mix(vec3(dot(done, vec3(.3, .55, .15))), done, 1.25));
  float all = ramp(pixel * .7, -pixel * .7, d), shade = mix(.74, .58, sunk) * exp(-max(0., formOf(p - mix(vec2(.08, -.15), vec2(.03, -.05), sunk), isRound)) * mix(7.5, 11., sunk)) * ramp(1.5, 1.2, max(abs(p.x), abs(p.y)));
  float halo = exp(-max(0., d) * 8.) * moment.y * .30 * ramp(1.5, 1.2, max(abs(p.x), abs(p.y)));
  // The mist lies over its foot, and grows denser towards it.
  if (all > 0. && p.y < 0.) { vec4 veil = texture(uMist, at / vec2(858., 150.)) * ramp(-.1, -1., p.y); done = veil.rgb + done * (1. - veil.a); }
  return vec4(done * all + hue * halo * (1. - all), all + (1. - all) * max(shade, halo * .5));
}

void main() { color = button(gl_FragCoord.xy / uSize * vec2(858., 150.)); }`;

/** One of the buttons, standing in the mist. */
export const BUTTON_SHADER = `${PRELUDE}${BUTTONS}${GLASS}${BUTTON}`;
