import * as THREE from 'three/webgpu';
import type { AreaView, EffectStyle, EffectView } from '../renderer.ts';
import { createAreas, createRings, createScorches, createSigils } from './ground.ts';
import type { Four } from './instances.ts';
import { rgb } from './instances.ts';
import { createFlashes } from './lights.ts';
import type { Particle } from './particles.ts';
import { createParticles } from './particles.ts';
import type { Wave } from './post.ts';
import {
  createFireballs,
  createGlows,
  createSlashes,
  createTendrils,
  createTrails,
  THROW,
} from './shapes.ts';

const TAU = Math.PI * 2;
const SCORCH_SECONDS = 5;
const WAVE_SECONDS = 0.45;
/** Events further away than this don't shake the camera. */
const SHAKE_DISTANCE = 16;
const CHEST = 0.9;

const between = (low: number, high: number) => low + Math.random() * (high - low);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** An effect that began before this frame, with what was chosen at random for it. */
interface Running {
  seed: number;
  /** Lower if it began together with many others, so that they don't add up to plain white. */
  share: number;
  /** Which way a slash goes. */
  turn: number;
  /** Particles owed, so that a steady stream doesn't depend on the frame rate. */
  owed: number;
}

interface Scorch {
  effect: EffectView;
  seed: number;
  start: number;
}

interface Shock {
  x: number;
  z: number;
  radius: number;
  start: number;
}

/** Turns renderer-neutral effects into light, particles and moving shapes. */
export function createEffects(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const particles = createParticles(scene);
  const flashes = createFlashes(scene);
  const scorchMarks = createScorches(scene);
  const areaShapes = createAreas(scene);
  const sigils = createSigils(scene);
  const rings = createRings(scene);
  const slashes = createSlashes(scene);
  const fireballs = createFireballs(scene);
  const tendrils = createTendrils(scene);
  const trails = createTrails(scene);
  const glows = createGlows(scene);
  const layers = [
    scorchMarks,
    areaShapes,
    sigils,
    rings,
    slashes,
    fireballs,
    tendrils,
    trails,
    glows,
  ];

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let running = new Map<number, Running>();
  let scorches: Scorch[] = [];
  let shocks: Shock[] = [];
  let turn = 1;
  let trauma = 0;
  let clock = 0;
  let focus = { x: 0, y: 0 };

  const shakeFrom = ({ position }: EffectView, amount: number) => {
    const distance = Math.hypot(position.x - focus.x, position.y - focus.y);
    trauma = Math.min(1, trauma + amount * Math.max(0, 1 - distance / SHAKE_DISTANCE));
  };

  const flash = (
    { position, palette }: EffectView,
    intensity: number,
    life: number,
    range: number,
    height = 3,
  ) =>
    flashes.add({
      x: position.x,
      y: height,
      z: position.y,
      color: palette.main,
      intensity,
      range,
      start: clock,
      life,
    });

  /** Throws particles in all directions, or within `spread` around `facing`. */
  const burst = (
    kind: 'sparks' | 'smoke' | 'shards',
    count: number,
    effect: EffectView,
    options: {
      speed: readonly [number, number];
      up: readonly [number, number];
      color: () => Four;
      life: readonly [number, number];
      size: readonly [number, number];
      from?: number;
      height?: number;
      spread?: number;
    } & Pick<Particle, 'drag' | 'gravity' | 'stretch' | 'swirl'>,
  ) => {
    const { speed, up, color, life, size, from = 0, height = 0.4, spread = TAU } = options;
    const { drag, gravity, stretch, swirl } = options;
    for (let i = 0; i < count; i++) {
      const angle = effect.facing + (Math.random() - 0.5) * spread;
      const fast = between(...speed);
      const [x, z] = [Math.cos(angle), Math.sin(angle)];
      const out = from * Math.sqrt(Math.random());
      particles.emit(kind, {
        position: [effect.position.x + x * out, height, effect.position.y + z * out],
        velocity: [x * fast, between(...up), z * fast],
        life: between(...life),
        size: between(...size),
        color: color(),
        ...(drag !== undefined && { drag }),
        ...(gravity !== undefined && { gravity }),
        ...(stretch !== undefined && { stretch }),
        ...(swirl !== undefined && { swirl }),
      });
    }
  };

  const explode = (effect: EffectView, share: number, spiky: boolean) => {
    const { palette, radius, position } = effect;
    const power = radius / 2;
    const many = (count: number) => Math.ceil(count * share);
    burst('sparks', many(190 * power), effect, {
      speed: [4 * power, 17 * power],
      up: [2, 12 * power],
      color: () => rgb(Math.random() < 0.4 ? palette.hot : palette.main, between(2.5, 6)),
      life: [0.35, 1.1],
      size: [0.045, 0.11],
      drag: 2.2,
      gravity: spiky ? 6 : 20,
      stretch: 0.035,
      swirl: spiky ? 1.6 : 0,
    });
    // Embers that hang in the air.
    burst('sparks', many(80 * power), effect, {
      speed: [0.5, 4 * power],
      up: [0.5, 4],
      color: () => rgb(palette.main, between(1.2, 3.5)),
      life: [0.9, 2.4],
      size: [0.03, 0.07],
      from: radius * 0.6,
      drag: 1.8,
      gravity: -0.8,
      swirl: 0.7,
    });
    burst('smoke', many(20 * power), effect, {
      speed: [0.8, 3.2 * power],
      up: [0.6, 2.4],
      color: () =>
        Math.random() < 0.45
          ? rgb(palette.main, between(0.08, 0.3))
          : rgb(spiky ? palette.deep : 0x9a8884, between(0.2, 0.6)),
      life: [0.8, 1.9],
      size: [0.5 * power, 1.1 * power],
      from: radius * 0.4,
      height: 0.6,
      drag: 2.5,
      gravity: -0.5,
    });
    burst('shards', many(12 * power), effect, {
      speed: [3, 9 * power],
      up: [4, 10 * power],
      color: () => rgb(spiky ? palette.main : palette.hot, between(0.4, 1.4)),
      life: [0.9, 1.7],
      size: [0.06, 0.17],
      drag: 0.6,
      gravity: 24,
    });
    flash(effect, 150 * power * Math.max(share, 0.3), 0.5, 9 + radius * 3);
    shakeFrom(effect, 0.28 * power * share);
    scorches.push({ effect, seed: Math.random() * 50, start: clock });
    shocks.push({ x: position.x, z: position.y, radius: radius * 1.7, start: clock });
  };

  /** What happens once, when an effect is first seen. `share` is lower if many start at once. */
  const begin: Partial<Record<EffectStyle, (effect: EffectView, share: number) => void>> = {
    slash(effect) {
      const { position, facing, arc, radius, palette } = effect;
      for (let i = 0; i < 34; i++) {
        // Follow the blade's edge as it passes.
        const part = Math.random();
        const angle = facing + (part - 0.5) * arc * turn;
        const at = radius * between(0.75, 1);
        const onwards = angle + (Math.PI / 2) * turn;
        const speed = between(3, 11);
        particles.emit('sparks', {
          position: [
            position.x + Math.cos(angle) * at,
            between(0.6, 1.2),
            position.y + Math.sin(angle) * at,
          ],
          velocity: [
            Math.cos(onwards) * speed + Math.cos(angle) * 3,
            between(0, 4),
            Math.sin(onwards) * speed + Math.sin(angle) * 3,
          ],
          life: between(0.15, 0.5),
          size: between(0.025, 0.06),
          color: rgb(Math.random() < 0.5 ? palette.hot : palette.main, between(1.6, 4.5)),
          drag: 4,
          gravity: 8,
          stretch: 0.04,
          delay: part * 0.09,
        });
      }
      flash(effect, 30, 0.2, 9);
    },

    throw(effect) {
      burst('sparks', 14, effect, {
        speed: [4, 10],
        up: [1, 4],
        color: () => rgb(effect.palette.main, between(1.5, 4)),
        life: [0.15, 0.4],
        size: [0.03, 0.06],
        spread: 0.9,
        height: 1.1,
        drag: 4,
        stretch: 0.03,
      });
    },

    nova(effect) {
      const { position, radius, palette } = effect;
      for (let i = 0; i < 170; i++) {
        // Everything is pulled in along a spiral.
        const angle = Math.random() * TAU;
        const out = radius * between(0.75, 1.1);
        const inwards = angle + Math.PI + 0.55;
        const speed = out * between(2.6, 3.6);
        particles.emit('sparks', {
          position: [
            position.x + Math.cos(angle) * out,
            between(0.1, 1.4),
            position.y + Math.sin(angle) * out,
          ],
          velocity: [Math.cos(inwards) * speed, between(0, 1.2), Math.sin(inwards) * speed],
          life: between(0.35, 0.65),
          size: between(0.03, 0.08),
          color: rgb(Math.random() < 0.3 ? palette.hot : palette.main, between(1.8, 4.5)),
          drag: 2.6,
          stretch: 0.05,
          delay: between(0, 0.14),
        });
      }
      flash(effect, 90, 0.5, 13);
      shakeFrom(effect, 0.22);
      shocks.push({ x: position.x, z: position.y, radius: radius * 1.3, start: clock });
    },

    fire: (effect, share) => explode(effect, share, false),
    void: (effect, share) => explode(effect, share, true),

    impact(effect, share) {
      const { palette } = effect;
      burst('sparks', Math.ceil(13 * share), effect, {
        speed: [4, 14],
        up: [1, 6],
        color: () => rgb(Math.random() < 0.5 ? palette.hot : palette.main, between(1.8, 4.5)),
        life: [0.15, 0.45],
        size: [0.03, 0.065],
        spread: 1.5,
        height: CHEST,
        drag: 3.5,
        gravity: 14,
        stretch: 0.04,
      });
      shakeFrom(effect, 0.035 * share);
    },

    death(effect, share) {
      const { palette, radius } = effect;
      burst('shards', Math.ceil(16 * share), effect, {
        speed: [2, 9],
        up: [2, 9],
        color: () => rgb(palette.main, between(0.6, 1.6)),
        life: [0.7, 1.5],
        size: [0.08, 0.2],
        from: radius,
        spread: 2.4,
        height: 0.7,
        drag: 0.8,
        gravity: 24,
      });
      burst('sparks', Math.ceil(26 * share), effect, {
        speed: [0.2, 2],
        up: [0.8, 4.5],
        color: () => rgb(palette.main, between(1.2, 3.5)),
        life: [0.5, 1.4],
        size: [0.03, 0.08],
        from: radius,
        height: 0.6,
        drag: 1.5,
        gravity: -1,
        swirl: 0.8,
      });
      flash(effect, 16 * share, 0.3, 6);
    },
  };

  /** What is drawn anew every frame. `seconds` is how long the frame took. */
  const draw: Partial<
    Record<EffectStyle, (effect: EffectView, state: Running, seconds: number) => void>
  > = {
    charge(effect, state, seconds) {
      const { position, radius, palette, progress } = effect;
      const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
      const size = radius * (1.08 - 0.08 * progress);
      const spin = clock * 1.4 + state.seed;
      sigils.add([position.x, position.y, size, spin], [progress * 1.5, spin, 1.1, 0], hot, main);
      glows.add(
        [position.x, CHEST, position.y, 0.4 + progress * 1.3],
        rgb(palette.main, progress * 0.9, progress),
      );
      flash(effect, 40 * progress, 0, 9);
      for (state.owed += seconds * 260; state.owed >= 1; state.owed--) {
        const angle = Math.random() * TAU;
        const out = radius * between(0.5, 1);
        particles.emit('sparks', {
          position: [position.x + Math.cos(angle) * out, 0.1, position.y + Math.sin(angle) * out],
          velocity: [-Math.cos(angle) * out * 2, between(1, 4), -Math.sin(angle) * out * 2],
          life: between(0.25, 0.5),
          size: between(0.025, 0.055),
          color: rgb(palette.main, between(1.5, 4)),
          drag: 1,
          stretch: 0.04,
        });
      }
    },

    slash({ position, facing, radius, arc, palette, progress }, { seed, turn }) {
      const [hot, main] = [rgb(palette.hot, 1.5), rgb(palette.main, 1.3)];
      const { x, y } = position;
      const look = (brightness: number): Four => [progress, seed, brightness, turn];
      slashes.add([x, 1.55, y, facing], [radius, arc * 1.15, 0.5, 1], look(2.8), hot, main);
      slashes.add([x, 1.35, y, facing], [radius * 0.82, arc, -0.4, 1], look(0.8), main, main);
    },

    claw({ position, facing, radius, arc, palette, progress }, { seed, turn }) {
      const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
      const look: Four = [progress, seed, 2.6, turn];
      slashes.add([position.x, 1.3, position.y, facing], [radius, arc, 1, 3], look, hot, main);
    },

    nova({ position, radius, palette, progress }, { seed }) {
      const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
      const { x, y } = position;
      rings.add([x, y, radius * 1.15, 0], [progress, seed, 1.5, 0], hot, main);
      const spin = clock * 4 + seed;
      const closing = radius * (1 - easeOut(progress) * 0.8);
      sigils.add([x, y, closing, spin], [2, spin, 1.2 * (1 - progress), 0], hot, main);
      glows.add([x, CHEST, y, 3 * (1 - progress)], rgb(palette.main, 1.1 * (1 - progress) ** 2, 1));
    },

    fire: (effect, state) => drawExplosion(effect, state, 0),
    void: (effect, state) => drawExplosion(effect, state, 0.75),

    impact({ position, palette, progress }, { share }) {
      const fade = share * (1 - progress) ** 2;
      glows.add([position.x, CHEST, position.y, 0.9 + progress], rgb(palette.main, fade, 1.5));
    },

    death({ position, radius, palette, progress }, { seed, share }) {
      const color = rgb(palette.main, 1.2);
      const place: Four = [position.x, position.y, radius * 4.5, 0];
      rings.add(place, [progress, seed, 1.2 * share, 0], color, color);
    },

    orb(effect, state, seconds) {
      const { position, origin = position, palette, progress } = effect;
      const distance = Math.hypot(position.x - origin.x, position.y - origin.y);
      const top = THROW.base + distance * THROW.perUnit;
      const x = origin.x + (position.x - origin.x) * progress;
      const z = origin.y + (position.y - origin.y) * progress;
      const start = 0.6;
      const height = start * (1 - progress) + top * 4 * progress * (1 - progress) + 0.15;

      const [hot, main] = [rgb(palette.hot, 1.4), rgb(palette.main, 1.4)];
      trails.add(
        [origin.x, start, origin.y, progress],
        [position.x, position.y, top, 0.4],
        hot,
        main,
      );
      const pulse = 1 + Math.sin(clock * 45) * 0.15;
      glows.add([x, height, z, 0.95 * pulse], rgb(palette.main, 1.5, 1.2));
      glows.add([x, height, z, 0.34], rgb(palette.hot, 5));
      flashes.add({
        x,
        y: height,
        z,
        color: palette.main,
        intensity: 25,
        range: 9,
        start: clock,
        life: 0,
      });
      for (state.owed += seconds * 150; state.owed >= 1; state.owed--) {
        particles.emit('sparks', {
          position: [x, height, z],
          velocity: [between(-1.5, 1.5), between(-1, 1.5), between(-1.5, 1.5)],
          life: between(0.25, 0.8),
          size: between(0.03, 0.08),
          color: rgb(Math.random() < 0.3 ? palette.hot : palette.main, between(1.6, 4.5)),
          drag: 1.5,
          gravity: 5,
          swirl: 0.5,
        });
      }
    },

    leech(effect, state, seconds) {
      const { position, origin = position, radius, palette, progress } = effect;
      const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
      const { share } = state;
      const reach = Math.min(1, progress * 9);
      const strength = 2.6 * Math.sqrt(share) * Math.min(1, (0.75 - progress) * 5);
      if (strength > 0) {
        for (let strand = 0; strand < 3; strand++) {
          const from: Four = [position.x, 1.2, position.y, state.seed + strand * 0.37];
          const to: Four = [origin.x, 1.6, origin.y, clock];
          const width = strand === 0 ? 0.2 : 0.1;
          tendrils.add(from, to, [reach, width, strength, 0], hot, main);
        }
      }

      // The mark closes in, faster and faster, until it blows up.
      const spin = clock * (1.5 + progress * 5) + state.seed * 9;
      const size = radius * (0.85 - 0.45 * progress ** 2);
      const brightness = (0.7 + 1.1 * progress ** 2) * share;
      sigils.add(
        [position.x, position.y, size, spin],
        [progress * 6, spin, brightness, 0],
        hot,
        main,
      );
      const beat = 0.6 + 0.4 * Math.sin(progress ** 2 * 55);
      glows.add(
        [position.x, CHEST, position.y, 0.5 + progress * 1.1 * beat],
        rgb(palette.main, (0.5 + progress * 1.6 * beat) * share, progress),
      );
      for (state.owed += seconds * 24; state.owed >= 1; state.owed--) {
        const angle = Math.random() * TAU;
        particles.emit('sparks', {
          position: [position.x + Math.cos(angle) * size, 0.1, position.y + Math.sin(angle) * size],
          velocity: [-Math.cos(angle) * 1.5, between(1, 3), -Math.sin(angle) * 1.5],
          life: between(0.3, 0.7),
          size: between(0.025, 0.055),
          color: rgb(palette.main, between(1.5, 4)),
          swirl: 0.6,
        });
      }
    },
  };

  const drawExplosion = (effect: EffectView, { seed, share }: Running, spikes: number) => {
    const { position, radius, palette, progress } = effect;
    const { x, y } = position;
    const [hot, main, deep] = [rgb(palette.hot), rgb(palette.main), rgb(palette.deep)];
    // Smaller if there are many, or they would hide everyone among them.
    const ball: Four = [x, radius * 0.35, y, radius * (0.4 + 0.4 * share)];
    fireballs.add(ball, [progress, seed, spikes, 2.4], hot, main, deep);
    const bright = [rgb(palette.hot), rgb(palette.main)] as const;
    rings.add(
      [x, y, radius * 1.5, 0],
      [Math.min(1, progress * 1.5), seed, 1.8 * share, 0],
      ...bright,
    );
    const blink = Math.max(0, 1 - progress * 5);
    if (blink > 0)
      glows.add([x, 1, y, radius * 1.7], rgb(palette.hot, 2.2 * share * blink ** 2, 1.5));
  };

  const drawScorches = () => {
    scorches = scorches.filter(({ start }) => clock - start < SCORCH_SECONDS);
    for (const { effect, seed, start } of scorches.slice(-48)) {
      const { position, radius, palette } = effect;
      const look: Four = [(clock - start) / SCORCH_SECONDS, seed, 0, 0];
      const place: Four = [position.x, position.y, radius * 1.1, seed];
      scorchMarks.add(place, look, rgb(palette.main));
    }
  };

  const point = new THREE.Vector3();
  const findWaves = (): Wave[] => {
    shocks = shocks.filter(({ start }) => clock - start < WAVE_SECONDS);
    if (calm.matches) return [];
    const visibleHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return shocks
      .toSorted((a, b) => b.radius - a.radius)
      .map(({ x, z, radius, start }) => {
        const progress = (clock - start) / WAVE_SECONDS;
        point.set(x, 0.5, z);
        const distance = point.distanceTo(camera.position);
        point.project(camera);
        return {
          x: (point.x + 1) / 2,
          y: (1 - point.y) / 2,
          radius: (radius * easeOut(progress)) / (distance * visibleHeight),
          strength: 0.022 * (1 - progress) ** 2,
        };
      });
  };

  return {
    /**
     * `now` is in seconds and never jumps. Returns what else the picture needs: how strongly it
     * shakes, from 0 to 1, and the waves that run through it.
     */
    show(
      now: number,
      view: { focus: typeof focus; areas: readonly AreaView[]; effects: readonly EffectView[] },
    ): { shake: number; waves: Wave[] } {
      const seconds = now - clock;
      clock = now;
      focus = view.focus;
      trauma = Math.max(0, trauma - seconds * 1.7);

      const started = new Map<EffectStyle, number>();
      for (const { id, style } of view.effects) {
        if (!running.has(id)) started.set(style, (started.get(style) ?? 0) + 1);
      }
      const next = new Map<number, Running>();
      for (const effect of view.effects) {
        const { id, style } = effect;
        let state = running.get(id);
        if (!state) {
          const share = 1 / Math.sqrt(started.get(style) ?? 1);
          begin[style]?.(effect, share);
          state = { seed: Math.random() * 20, share, turn, owed: 0 };
          if (style === 'slash') turn = -turn;
        }
        next.set(id, state);
        draw[style]?.(effect, state, seconds);
      }
      running = next;

      for (const { position, facing, radius, arc, color, opacity } of view.areas) {
        areaShapes.add([position.x, position.y, radius, facing], [arc, opacity, 0, 0], rgb(color));
      }
      drawScorches();
      const waves = findWaves();
      particles.advance(clock);
      flashes.advance(clock);
      for (const layer of layers) layer.flush();
      return { shake: calm.matches ? 0 : trauma ** 2, waves };
    },
  };
}
