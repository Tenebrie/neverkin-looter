import * as THREE from 'three/webgpu';
import {
  abs,
  atan,
  cos,
  float,
  max,
  min,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  positionGeometry,
  select,
  sin,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { createLayer, four } from './instances.ts';
import { ramp } from './ramp.ts';

const TAU = Math.PI * 2;

/**
 * Flat shapes on the floor. `place` is x, z, radius and angle. The middle of the shape is at (0, 0)
 * in `point`, and its edge is at distance 1.
 */
function createGroundLayer(
  scene: THREE.Scene,
  height: number,
  names: string[],
  capacity: number,
  paint: (point: THREE.Node<'vec2'>) => {
    color: THREE.Node<'vec3'>;
    opacity: THREE.Node<'float'>;
  },
  blending: THREE.Blending = THREE.AdditiveBlending,
) {
  const material = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending,
  });
  const place = four('place');
  const corner = positionGeometry.xy.mul(2);
  const turned = vec2(
    corner.x.mul(cos(place.w)).sub(corner.y.mul(sin(place.w))),
    corner.x.mul(sin(place.w)).add(corner.y.mul(cos(place.w))),
  ).mul(place.z);
  material.positionNode = vec3(place.x.add(turned.x), height, place.y.add(turned.y));
  material.side = THREE.DoubleSide;
  const { color, opacity } = paint(uv().mul(2).sub(1));
  material.colorNode = color;
  material.opacityNode = opacity;
  const shape = new THREE.PlaneGeometry(1, 1);
  return createLayer(scene, shape, material, ['place', ...names], capacity);
}

/** Burn marks with glowing cracks that cool down. `look` is age from 0 to 1, and a seed. */
export const createScorches = (scene: THREE.Scene) =>
  createGroundLayer(
    scene,
    0.02,
    ['look', 'tint'],
    48,
    (point) => {
      const look = four('look');
      const tint = four('tint');
      const spot = vec3(point.mul(2.2), look.y);
      const ragged = point.length().add(mx_fractal_noise_float(spot, 3).mul(0.3));
      const burnt = ramp(0.95, 0.35, ragged);
      const ridge = abs(mx_fractal_noise_float(spot.mul(1.7).add(7), 2)).oneMinus();
      const cracks = ramp(0.9, 1, ridge).mul(ramp(0.85, 0.2, ragged));
      const heat = look.x.mul(5).negate().exp();
      const centre = ramp(0.7, 0, ragged).mul(look.x.mul(22).negate().exp());
      const glow = cracks.mul(heat).mul(5).add(centre.mul(3));
      return {
        color: tint.xyz.mul(glow).add(vec3(0.006, 0.005, 0.008)),
        opacity: burnt.mul(0.8).mul(ramp(1, 0.6, look.x)),
      };
    },
    THREE.NormalBlending,
  );

/** Attack areas. `shape` is the angle and the opacity. */
export const createAreas = (scene: THREE.Scene) =>
  createGroundLayer(
    scene,
    0.03,
    ['shape', 'tint'],
    512,
    (point) => {
      const shape = four('shape');
      const distance = point.length();
      const angle = abs(atan(point.y, point.x));
      const isSlice = shape.x.lessThan(TAU - 0.01);
      const toSide = select(
        isSlice,
        select(
          angle.lessThan(shape.x.mul(0.5)),
          sin(min(shape.x.mul(0.5).sub(angle), Math.PI / 2)).mul(distance),
          float(-1),
        ),
        float(1),
      );
      const inside = min(distance.oneMinus(), toSide);
      const rim = ramp(0.07, 0.015, inside).mul(1.6);
      const fill = mix(0.35, 1, distance.mul(distance));
      return {
        color: four('tint').xyz.mul(rim.add(1)),
        opacity: shape.y.mul(fill.add(rim)).mul(ramp(0, 0.015, inside)),
      };
    },
    THREE.NormalBlending,
  );

/** Shockwaves. `look` is progress, a seed and brightness. */
export const createRings = (scene: THREE.Scene) =>
  createGroundLayer(scene, 0.06, ['look', 'hot', 'main'], 128, (point) => {
    const look = four('look');
    const distance = point.length();
    const front = look.x.oneMinus().pow(3).oneMinus().mul(0.95);
    const direction = point.div(max(distance, 0.001));
    const uneven = mx_noise_float(vec3(direction.mul(5), look.y.add(distance.mul(2))));
    const behind = front.sub(distance).add(uneven.mul(0.06));
    const band = ramp(-0.03, 0.01, behind).mul(ramp(0.32, 0, behind));
    const streaks = mx_noise_float(vec3(direction.mul(16), look.y))
      .mul(0.5)
      .add(0.6);
    const strength = band.mul(band.add(streaks)).mul(look.x.oneMinus().pow(1.5)).mul(look.z);
    return { color: mix(four('main').xyz, four('hot').xyz, band.pow(4)), opacity: strength };
  });

/** Magic circles. `look` is how far it is drawn, rotation and brightness. */
export const createSigils = (scene: THREE.Scene) =>
  createGroundLayer(scene, 0.05, ['look', 'hot', 'main'], 128, (point) => {
    const look = four('look');
    const distance = point.length();
    const line = (off: THREE.Node<'float'>, width: number) => ramp(width, width * 0.25, abs(off));
    const angle = atan(point.y, point.x);
    const triangle = (turn: THREE.Node<'float'>, size: number) => {
      const third = TAU / 3;
      const folded = angle
        .add(turn)
        .add(TAU * 4)
        .mod(third)
        .sub(third / 2);
      return line(cos(folded).mul(distance).sub(size), 0.025);
    };
    const runes = ramp(0.1, 0.3, sin(angle.add(look.y.mul(1.5)).mul(14)))
      .mul(ramp(0, 0.4, sin(angle.sub(look.y).mul(5)).add(0.6)))
      .mul(line(distance.sub(0.83), 0.07));
    const lines = line(distance.sub(0.95), 0.03)
      .add(line(distance.sub(0.71), 0.02))
      .add(triangle(look.y, 0.35))
      .add(triangle(look.y.negate().add(Math.PI / 3), 0.35))
      .add(runes);
    const drawn = ramp(0, 0.05, look.x.mul(TAU * 1.05).sub(angle.add(Math.PI)));
    const haze = ramp(1, 0.2, distance).mul(0.12);
    return {
      color: mix(four('main').xyz, four('hot').xyz, lines.clamp(0, 1).mul(0.5)),
      opacity: lines
        .mul(drawn)
        .add(haze)
        .mul(look.z)
        .mul(ramp(1, 0.98, distance)),
    };
  });
