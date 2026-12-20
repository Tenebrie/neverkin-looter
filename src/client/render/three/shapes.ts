import * as THREE from 'three/webgpu';
import {
  abs,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  Discard,
  Fn,
  max,
  mix,
  mx_fractal_noise_float,
  mx_noise_float,
  normalize,
  normalView,
  positionGeometry,
  select,
  sin,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { createLayer, four } from './instances.ts';
import { ramp } from './ramp.ts';

const glowing = () =>
  new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

/**
 * Blades of light that sweep along an arc. `place` is x, height, z and facing. `shape` is radius,
 * arc, tilt and how many separate claws there are. `look` is progress, seed, brightness and which
 * way it goes: 1 or -1.
 */
export function createSlashes(scene: THREE.Scene) {
  const place = four('place');
  const shape = four('shape');
  const look = four('look');
  const material = glowing();

  const along = positionGeometry.x.add(0.5);
  const across = positionGeometry.y.add(0.5);
  const angle = place.w.add(along.sub(0.5).mul(shape.y).mul(look.w));
  // Thin at both ends, like a crescent.
  const width = sin(along.mul(Math.PI)).pow(0.6).mul(0.62).add(0.04);
  const reach = shape.x.mul(across.oneMinus().mul(width).oneMinus());
  const lift = along.sub(0.5).mul(shape.z).add(across.oneMinus().mul(0.25));
  material.positionNode = vec3(
    place.x.add(cos(angle).mul(reach)),
    max(place.y.add(lift), 0.08),
    place.z.add(sin(angle).mul(reach)),
  );

  const u = uv().x;
  const v = uv().y;
  const head = look.x.mul(2.6).clamp(0, 1).oneMinus().pow(2).oneMinus().mul(1.15);
  const behind = head.sub(u);
  const swept = ramp(0, 0.04, behind).mul(behind.mul(2.2).negate().exp());
  const streaks = mx_noise_float(vec3(u.mul(2.5).sub(look.x.mul(3)), v.mul(13), look.y));
  const eaten = ramp(look.x.mul(1.5).sub(0.75), look.x.mul(1.5).sub(0.35), streaks.add(0.5));
  const edge = ramp(0.75, 0.97, v).mul(ramp(1, 0.985, v));
  const body = v.pow(1.8).mul(streaks.mul(0.9).add(0.55)).clamp(0, 1);
  const claws = ramp(0.55, 0.95, sin(v.mul(shape.w).mul(Math.PI)).abs());
  const blade = select(shape.w.greaterThan(1), claws, body.add(edge.mul(2.4)));
  const tip = ramp(0.16, 0, abs(behind.sub(0.05)))
    .mul(v.pow(3))
    .mul(2);
  const strength = blade.add(tip).mul(swept).mul(eaten).mul(look.x.oneMinus()).mul(look.z);
  const heat = edge
    .add(tip)
    .add(select(shape.w.greaterThan(1), claws.mul(0.4), 0))
    .clamp(0, 1);
  material.colorNode = mix(four('main').xyz, four('hot').xyz, heat);
  material.opacityNode = strength;

  const strip = new THREE.PlaneGeometry(1, 1, 48, 8);
  const names = ['place', 'shape', 'look', 'hot', 'main'];
  const layer = createLayer(scene, strip, material, names, 256);
  layer.mesh.renderOrder = 5;
  return layer;
}

/**
 * Balls of fire that burn away from the outside. `place` is the centre and radius. `look` is
 * progress, seed, spikiness and brightness.
 */
export function createFireballs(scene: THREE.Scene) {
  const place = four('place');
  const look = four('look');
  const material = new THREE.MeshBasicNodeMaterial();

  const direction = positionGeometry.normalize();
  const seeded = direction.mul(1.5).add(vec3(look.y, look.x.mul(-1.6), look.y.mul(1.7)));
  const lumps = mx_fractal_noise_float(seeded, 3);
  const spikes = abs(mx_noise_float(direction.mul(3.2).add(look.y)))
    .oneMinus()
    .pow(5);
  const swell = look.x.oneMinus().pow(4).oneMinus();
  const radius = place.w.mul(swell).mul(lumps.mul(0.55).add(0.85).add(spikes.mul(look.z)));
  const rise = look.x.mul(look.x).mul(place.w).mul(0.5);
  material.positionNode = place.xyz
    .add(direction.mul(radius).mul(vec3(1, 0.85, 1)))
    .add(vec3(0, rise, 0));

  const way = varying(direction);
  material.colorNode = Fn(() => {
    const flow = vec3(look.y.mul(3), look.x.mul(-2.5), look.y);
    const fine = mx_fractal_noise_float(way.mul(3.4).add(flow), 4);
    Discard(fine.mul(0.5).add(0.5).lessThan(look.x.mul(1.5).sub(0.38)));
    const facing = normalView.z.abs();
    const heat = look.x.oneMinus().mul(1.25).add(fine.mul(0.7)).add(facing.mul(0.35)).sub(0.6);
    const deep = four('deep').xyz.mul(0.12);
    const warm = mix(deep, four('main').xyz, ramp(0.05, 0.4, heat));
    const hottest = mix(warm, four('hot').xyz, ramp(0.5, 1.15, heat));
    return hottest.mul(heat.clamp(0, 1.2).pow(2).mul(look.w).add(0.5));
  })();

  const ball = new THREE.IcosahedronGeometry(1, 7);
  return createLayer(scene, ball, material, ['place', 'look', 'hot', 'main', 'deep'], 64);
}

/** Soft lights that face the camera. `place` is the centre and size. `look` is colour and rays. */
export function createGlows(scene: THREE.Scene) {
  const place = four('place');
  const look = four('look');
  const material = glowing();
  const centre = cameraViewMatrix.mul(vec4(place.xyz, 1)).xyz;
  const corner = vec3(positionGeometry.xy.mul(2).mul(place.w), 0);
  material.vertexNode = cameraProjectionMatrix.mul(vec4(centre.add(corner), 1));
  const point = uv().mul(2).sub(1);
  const distance = point.length();
  const soft = ramp(1, 0, distance).pow(3);
  const diagonal = vec2(point.x.add(point.y), point.x.sub(point.y)).mul(0.707);
  const ray = (at: THREE.Node<'vec2'>, length: number) =>
    max(abs(at.x.mul(at.y)).mul(60).oneMinus(), 0)
      .pow(3)
      .mul(ramp(length, 0, distance));
  const rays = ray(point, 1).add(ray(diagonal, 0.6)).mul(look.w);
  material.colorNode = look.xyz.mul(soft.add(rays));
  const layer = createLayer(scene, new THREE.PlaneGeometry(1, 1), material, ['place', 'look'], 256);
  layer.mesh.renderOrder = 7;
  return layer;
}

/** A band that faces the camera, along a path through space. Both are functions of 0 to 1. */
function ribbon(
  pathAt: (part: THREE.Node<'float'>) => THREE.Node<'vec3'>,
  widthAt: (part: THREE.Node<'float'>) => THREE.Node<'float'>,
) {
  const part = positionGeometry.x.add(0.5);
  const here = cameraViewMatrix.mul(vec4(pathAt(part), 1)).xyz;
  const next = cameraViewMatrix.mul(vec4(pathAt(part.add(0.01)), 1)).xyz;
  const step = next.xy.sub(here.xy);
  const along = select(step.length().greaterThan(0.00001), normalize(step), vec2(1, 0));
  const side = vec2(along.y.negate(), along.x).mul(positionGeometry.y.mul(2).mul(widthAt(part)));
  return cameraProjectionMatrix.mul(vec4(here.add(vec3(side, 0)), 1));
}

/**
 * Writhing strands that carry something from `from` to `to`. Both are a point, followed by a seed
 * and by the time in seconds. `look` is how far it reaches, width and brightness.
 */
export function createTendrils(scene: THREE.Scene) {
  const from = four('from');
  const to = four('to');
  const look = four('look');
  const material = glowing();
  const span = to.xyz.sub(from.xyz);
  const sideways = normalize(vec3(span.z.negate(), 0.0001, span.x));
  material.vertexNode = ribbon(
    (part) => {
      const t = part.mul(look.x);
      const loose = sin(t.mul(Math.PI));
      const wave = sin(t.mul(9).add(from.w.mul(20)).sub(to.w.mul(7)))
        .mul(0.22)
        .add(sin(t.mul(21).add(from.w.mul(50)).add(to.w.mul(11))).mul(0.07))
        .add(sin(from.w.mul(90)).mul(0.7));
      const arch = sin(from.w.mul(33)).mul(0.6).add(1.1);
      return from.xyz
        .add(span.mul(t))
        .add(sideways.mul(wave.mul(loose)))
        .add(vec3(0, loose.mul(arch), 0));
    },
    (part) => look.y.mul(sin(part.mul(Math.PI)).mul(0.5).add(0.5)),
  );
  const u = uv().x;
  const v = abs(uv().y.mul(2).sub(1));
  const pulses = sin(u.mul(16).sub(to.w.mul(26)).add(from.w.mul(60)))
    .mul(0.5)
    .add(0.5)
    .pow(3);
  const core = ramp(0.35, 0, v);
  const halo = ramp(1, 0, v).pow(2);
  material.colorNode = mix(four('main').xyz, four('hot').xyz, core.mul(pulses.mul(0.6).add(0.4)));
  material.opacityNode = halo.mul(0.5).add(core).mul(pulses.mul(1.4).add(0.35)).mul(look.z);
  const strip = new THREE.PlaneGeometry(1, 1, 40, 1);
  const layer = createLayer(scene, strip, material, ['from', 'to', 'look', 'hot', 'main'], 256);
  layer.mesh.renderOrder = 5;
  return layer;
}

/** How high something is above the straight line between its start and its landing. */
export const THROW = { base: 1.2, perUnit: 0.22 };

/**
 * The tail of something thrown. `from` is the start and progress. `to` is the landing's x and z,
 * the top of the curve, and how much of the flight the tail covers.
 */
export function createTrails(scene: THREE.Scene) {
  const from = four('from');
  const to = four('to');
  const material = glowing();
  material.vertexNode = ribbon(
    (part) => {
      const t = max(from.w.sub(part.oneMinus().mul(to.w)), 0);
      const height = from.y.mul(t.oneMinus()).add(to.z.mul(4).mul(t).mul(t.oneMinus()));
      return vec3(mix(from.x, to.x, t), height, mix(from.z, to.y, t));
    },
    (part) => part.pow(0.8).mul(0.3),
  );
  const u = uv().x;
  const v = abs(uv().y.mul(2).sub(1));
  const core = ramp(0.5, 0, v).mul(u.pow(2));
  material.colorNode = mix(four('main').xyz, four('hot').xyz, core);
  material.opacityNode = ramp(1, 0, v).pow(1.5).mul(u.pow(1.5)).add(core).mul(2.5);
  const strip = new THREE.PlaneGeometry(1, 1, 32, 1);
  const layer = createLayer(scene, strip, material, ['from', 'to', 'hot', 'main'], 32);
  layer.mesh.renderOrder = 5;
  return layer;
}
