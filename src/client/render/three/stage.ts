import * as THREE from 'three/webgpu';
import type { EffectView } from '../renderer.ts';
import type { Aside, Contact, Contacts } from './contacts.ts';
import { addShock, calmDown } from './cameraShake.ts';
import { createFloorLights } from './floorLights.ts';
import { createFloorNoise } from './floorNoise.ts';
import { createFlyingCards } from './flyingCards.ts';
import { createBlurStreaks } from './blurStreaks.ts';
import { createFlyingSpears } from './flyingSpears.ts';
import { createGlows } from './glows.ts';
import { createRings, createSigils, createWells } from './groundMarks.ts';
import type { Four } from './instances.ts';
import { createLightBodies } from './lightBodies.ts';
import type { LightMap } from './lightMap.ts';
import { createFlashes } from './lights.ts';
import type { Paving } from './pavingJoints.ts';
import type { Particle, ParticleKind } from './particles.ts';
import { createParticles } from './particles.ts';
import type { Wave } from './postProcessing.ts';
import { createTendrils } from './tendrils.ts';

export const TAU = Math.PI * 2;
/** The height of most things that happen to someone. */
export const CHEST = 0.9;
const WAVE_SECONDS = 0.45;
/** Events further away than this don't shake the camera. */
const SHAKE_DISTANCE = 16;

export const between = (low: number, high: number) => low + Math.random() * (high - low);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** How many particles to add each frame for a steady stream, whatever the frame rate. */
export function createStream(perSecond: number): (seconds: number) => number {
    let owed = 0;
    return (seconds) => {
        owed += seconds * perSecond;
        const whole = Math.floor(owed);
        owed -= whole;
        return whole;
    };
}

/** The weapon in someone's hand, or the hand if it is empty: where it ends, and which way it points. */
export interface WeaponEnd {
    tip: THREE.Vector3;
    along: THREE.Vector3;
    /** How far the end is from the hand, in metres. */
    length: number;
    hand: 'mainHand' | 'offHand';
}
/** In that hand, or else the one that is furthest ahead of them. Undefined for those without hands. */
type FindWeaponEnd = (
    actor: number,
    facing: number,
    hand?: WeaponEnd['hand'],
) => WeaponEnd | undefined;

/** What effects ask about the hands of whoever they belong to. */
export interface Hands {
    findWeaponEnd: FindWeaponEnd;
    /** Which way their weapon sweeps, see `Mover.getSweep`. */
    findSweep: (actor: number, isLeft?: boolean) => 1 | -1 | undefined;
    /** The ends of the feet that they kick with, see `findKickingFeet`. Empty for those without legs. */
    findKick: (actor: number, facing: number) => readonly THREE.Vector3[];
    /** Where their feet have come down since `before`, see `findLandings`. */
    findLandings: (
        actor: number,
        slot: string | undefined,
        before: boolean[],
    ) => readonly THREE.Vector3[];
}

interface Shock {
    x: number;
    z: number;
    radius: number;
    start: number;
}

/** What effects share: light, particles, common shapes and the camera's reaction. */
export function createStage(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    light: LightMap,
    getPaving: () => Paving | undefined,
) {
    const particles = createParticles(scene);
    const flashes = createFlashes(scene);
    const layers: { flush(): void }[] = [];
    /** Draws a layer every frame, with what was added to it during that frame. */
    const layer = <Layer extends { flush(): void }>(added: Layer): Layer => {
        layers.push(added);
        return added;
    };

    /** What bends the picture, drawn apart from everything else, see `createBentAir`. */
    const air = new THREE.Scene();
    air.name = 'Bent Air';
    const bending: { seen: THREE.Mesh; bent: THREE.Mesh }[] = [];

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let shocks: Shock[] = [];
    let shaken = 0;
    let clock = 0;
    let focus = { x: 0, y: 0 };
    let contacts: Contacts = {
        ...{ touch: () => undefined, findLevel: () => undefined, findSlope: () => 0 },
        findSize: () => 1,
    };
    let hands: Hands = {
        findWeaponEnd: () => undefined,
        findSweep: () => undefined,
        findKick: () => [],
        findLandings: () => [],
    };
    /** For those without hands. */
    let nextTurn: 1 | -1 = 1;

    /** Throws particles in all directions, or within `spread` around `facing`. */
    const burst = (
        kind: ParticleKind | ((particle: Particle) => void),
        count: number,
        effect: Pick<EffectView, 'position' | 'facing'>,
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
        const throwOne =
            typeof kind === 'string'
                ? (particle: Particle) => particles.emit(kind, particle)
                : kind;
        for (let i = 0; i < count; i++) {
            const angle = effect.facing + (Math.random() - 0.5) * spread;
            const fast = between(...speed);
            const [x, z] = [Math.cos(angle), Math.sin(angle)];
            const out = from * Math.sqrt(Math.random());
            throwOne({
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
        scene,
        /** What the lamps around shine on the floor, and where that ends. */
        light,
        /** What the floor is laid with by now, if with slabs. */
        getPaving,
        particles,
        layer,
        /** Bends the picture wherever that layer is drawn, with the same instances. */
        bend({ mesh: seen }: { mesh: THREE.Mesh }, material: THREE.Material): void {
            const bent = new THREE.Mesh(seen.geometry, material);
            bent.frustumCulled = false;
            air.add(bent);
            bending.push({ seen, bent });
        },
        burst,
        floorNoise: createFloorNoise(),
        floorLights: layer(createFloorLights(scene)),
        sigils: layer(createSigils(scene)),
        rings: layer(createRings(scene)),
        wells: layer(createWells(scene)),
        glows: layer(createGlows(scene)),
        cards: layer(createFlyingCards(scene)),
        spears: layer(createFlyingSpears(scene)),
        /** Brambles from one place to another. */
        tendrils: layer(createTendrils(scene)),
        lights: layer(createLightBodies(scene)),
        blurs: layer(createBlurStreaks(scene)),
        /** Seconds, without jumps. */
        get clock() {
            return clock;
        },
        /** Lights up the surroundings, fading over `life` seconds. With 0, it lasts for one frame. */
        flash(
            { position, theme }: Pick<EffectView, 'position' | 'theme'>,
            intensity: number,
            life: number,
            range: number,
            height = 3,
        ): void {
            const { x, y: z } = position;
            const color = theme.main;
            flashes.add({ x, y: height, z, color, intensity, range, start: clock, life });
        },
        /** Shakes the camera, less so if it happens far away. */
        shake({ position }: Pick<EffectView, 'position'>, amount: number): void {
            const distance = Math.hypot(position.x - focus.x, position.y - focus.y);
            shaken = addShock(shaken, amount * Math.max(0, 1 - distance / SHAKE_DISTANCE));
        },
        /** Sends out a wave that bends the picture. */
        wave({ position }: Pick<EffectView, 'position'>, radius: number): void {
            shocks.push({ x: position.x, z: position.y, radius, start: clock });
        },

        /**
         * Returns what tells where the weapon of whoever an effect follows ends, whenever it is asked. It stays with the
         * hand that was ahead at first, whatever the other one does meanwhile, unless it is told which hand.
         */
        watchWeaponEnd(inHand?: WeaponEnd['hand']) {
            let hand = inHand;
            return ({ follows, facing }: Pick<EffectView, 'follows' | 'facing'>) => {
                if (follows === undefined) return undefined;
                const end = hands.findWeaponEnd(follows, facing, hand);
                hand ??= end?.hand;
                return end;
            };
        },
        /** Which way a blade goes, as the hand that swings it: 1 to the right. Without one, back and forth. */
        getSweep({ user, isLeft }: Pick<EffectView, 'user' | 'isLeft'>): 1 | -1 {
            const sweep = user === undefined ? undefined : hands.findSweep(user, isLeft);
            if (sweep !== undefined) return sweep;
            nextTurn = nextTurn === 1 ? -1 : 1;
            return nextTurn;
        },

        /** Where the feet are that this kicks with. */
        findKick: ({ user, facing }: Pick<EffectView, 'user' | 'facing'>) =>
            user === undefined ? [] : hands.findKick(user, facing),

        /** Returns what tells where the feet of its user came down since it was last asked, or only those that wear it. */
        watchLandings() {
            const before: boolean[] = [];
            return ({ user, slot }: Pick<EffectView, 'user' | 'slot'>) =>
                user === undefined ? [] : hands.findLandings(user, slot, before);
        },

        /**
         * Where an attack met the body that it hit, whenever it is asked, as that moves on. Without a body, it is where
         * the effect is.
         */
        touch({ struck, user, facing, position }: EffectView, aside?: Aside): Contact {
            const contact =
                struck === undefined ? undefined : contacts.touch(struck, user, facing, aside);
            const still = new THREE.Vector3(position.x, CHEST, position.y);
            return contact ?? (() => still);
        },
        /** How high an attack meets someone, see `Contacts`. */
        findLevel: (target: number, by?: number) => contacts.findLevel(target, by),
        findSize: ({ struck }: Pick<EffectView, 'struck'>) =>
            struck === undefined ? 1 : contacts.findSize(struck),

        /** Returns the seconds since the last frame. */
        beginFrame(
            now: number,
            newFocus: typeof focus,
            newHands: Hands,
            newContacts: Contacts,
        ): number {
            hands = newHands;
            contacts = newContacts;
            const seconds = now - clock;
            clock = now;
            focus = newFocus;
            shaken = calmDown(shaken, seconds);
            return seconds;
        },
        /** Returns how strongly the picture shakes, from 0 to 1, and what bends it. */
        endFrame(): { shake: number; waves: Wave[]; air: THREE.Scene | undefined } {
            particles.advance(clock);
            flashes.advance(clock);
            for (const added of layers) added.flush();
            for (const { seen, bent } of bending) bent.visible = seen.visible;
            const isBent = !calm.matches && bending.some(({ bent }) => bent.visible);
            return {
                shake: calm.matches ? 0 : shaken ** 2,
                waves: findWaves(),
                air: isBent ? air : undefined,
            };
        },
    };
}

export type Stage = ReturnType<typeof createStage>;
