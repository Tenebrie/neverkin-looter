// How much garbage bodies and effects make as they are drawn at 240 frames per second, in V8. For the whole game, see
// `measureTown.ts`.
//   node --no-warnings scripts/measureGarbage.ts                 every body and every effect, the worst first
//   node --no-warnings scripts/measureGarbage.ts halo unhugged   those, by the name of their style or model
//   --many 4       how many of each there are at once, 4 without it
//   --seconds 4    how long each is measured, after as long to warm up
//   --look fire    what the effects are made of, plain light without it
//   --where        also in which functions, for the names given
//
// Garbage is what is thrown away again, in megabytes per second. Browsers stop for a moment to clear it, which is felt
// when there is a lot. Nothing is drawn: this is only the work in JavaScript that comes before.
//
// `looks` is a sum of everything that was written for the GPU, always with the same random numbers. Work that is only
// meant to make less garbage leaves it as it was.
import { createHash } from 'node:crypto';
import { Session } from 'node:inspector/promises';
import { getHeapStatistics } from 'node:v8';
import { parseArgs } from 'node:util';
import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import type {
    ActorView,
    EffectStyle,
    EffectView,
    ElementLook,
} from '../src/client/render/renderer.ts';
import { EFFECT_SECONDS, getCustomStyle } from '../src/client/render/renderer.ts';
import { content } from '../src/content/gameContent.ts';
import type { Content } from '../src/sim/content.ts';
import { getActorDef } from '../src/sim/content.ts';

const FRAMES = 240;
const THEME = { hot: 0xffe0a0, main: 0xff8030, deep: 0x802010 };

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        many: { type: 'string', default: '4' },
        seconds: { type: 'string', default: '4' },
        look: { type: 'string' },
        where: { type: 'boolean', default: false },
    },
});
const LOOK = values.look as ElementLook | undefined;
const MANY = Number(values.many);
const TOTAL = Number(values.seconds) * FRAMES;

// What the client asks of a page, as there is none here.
Object.assign(globalThis, {
    window: { matchMedia: () => ({ matches: false }), innerWidth: 1920, innerHeight: 1080 },
});
let state = 0;
/** The same numbers in every run, and for whatever is measured, whatever was before it. */
Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
};
// Only now, as they ask the page for things while they load.
const { createActorModel } = await import('../src/client/render/three/actorModels.ts');
const { createContacts } = await import('../src/client/render/three/contacts.ts');
const { createEffects } = await import('../src/client/render/three/effects.ts');
const { getEffectSeconds, skillEffects } =
    await import('../src/client/render/three/skillEffects.ts');
const { createLightMap, createLitArea } = await import('../src/client/render/three/lightMap.ts');

/** Darkness, with floor everywhere. */
const light = createLightMap(createLitArea({ x: 0, z: 0, width: 1, depth: 1 }));

interface Measured {
    name: string;
    megabytes: number;
    looks: string;
}

/** Draws every frame twice as long as asked, and measures the second half. */
function measure(name: string, draw: (frame: number) => void, scene: THREE.Object3D): Measured {
    let bytes = 0;
    for (let frame = 0; frame < TOTAL * 2; frame++) {
        const before = getHeapStatistics().used_heap_size;
        draw(frame);
        const more = getHeapStatistics().used_heap_size - before;
        // Less than before means that it was just cleared.
        if (frame >= TOTAL && more > 0) bytes += more;
    }
    const looks = createHash('md5');
    for (let frame = TOTAL * 2; frame < TOTAL * 2 + FRAMES; frame += 7) {
        draw(frame);
        if (frame % 5 === 0) addLooks(looks, scene);
    }
    const megabytes = bytes / (TOTAL / FRAMES) / 2 ** 20;
    return { name, megabytes, looks: looks.digest('hex').slice(0, 8) };
}

function addLooks(looks: ReturnType<typeof createHash>, scene: THREE.Object3D): void {
    scene.updateMatrixWorld(true);
    scene.traverse((child) => {
        looks.update(Float64Array.from([...child.matrixWorld.elements, Number(child.visible)]));
        if (!(child instanceof THREE.Mesh)) return;
        const { attributes } = child.geometry as THREE.BufferGeometry;
        for (const { array } of Object.values(attributes)) looks.update(array as Float32Array);
    });
}

const measureEffect = (style: EffectStyle): Measured => {
    state = 1;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200);
    camera.position.set(0, 20, 13);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const effects = createEffects(scene, camera, light, () => undefined, []);
    const hands = {
        findWeaponEnd: () => undefined,
        findSweep: () => undefined,
        findKick: () => [],
        // Everyone runs, and puts a foot down eight times a second.
        findLandings: (_actor: number, _slot: string | undefined, before: boolean[]) =>
            before.push(true) % 30 === 0 ? [new THREE.Vector3()] : [],
    };
    const contacts = createContacts(() => undefined);
    // What lasts as long as its cause is there all the time, and everything else begins again and again.
    const frames = Math.round(getEffectSeconds(style) * FRAMES);
    const draw = (frame: number) => {
        const round = frames > 0 ? Math.floor(frame / frames) : 0;
        const progress = frames > 0 ? (frame % frames) / frames : 0.6;
        const shown = Array.from({ length: MANY }, (_, index): EffectView => {
            const facing = index * 1.3;
            const position = { x: index * 2 + frame * 0.002, y: 1 };
            const flights = [{ index: 0, heading: facing, part: progress }];
            const rest = {
                theme: THEME,
                radius: 0.8,
                height: 1.8,
                arc: 1.5,
                facing,
                flights,
                // As most hits are, for what a look only does then.
                isMelee: true,
                ...(LOOK && { look: LOOK }),
            };
            const origin = { x: index * 2, y: 4 };
            return { id: round * MANY + index, style, position, origin, progress, ...rest };
        });
        const view = { focus: { x: 0, y: 0 }, areas: [], effects: shown };
        effects.show(frame / FRAMES, view, hands, contacts);
    };
    return measure(style, draw, scene);
};

/** Everything that the skills of monsters have a body do, and nothing. */
const poses = [
    undefined,
    ...new Set(
        Object.values(content.skills).flatMap(({ vfx }) =>
            typeof vfx?.pose === 'string' ? [vfx.pose] : [],
        ),
    ),
];
type Model = Parameters<typeof createActorModel>[0];
const measureBody = (model: Model): Measured => {
    state = 1;
    const scene = new THREE.Scene();
    const bodies = Array.from({ length: MANY }, () => createActorModel(model, 0.5, vec3(0)));
    for (const { body } of bodies) scene.add(body);
    const draw = (frame: number) => {
        const clock = frame / FRAMES;
        // Walks for a while, stands for a while, and does the next thing every half second.
        const name = poses[Math.floor(clock * 2) % poses.length];
        const progress = ((clock * 4) % 2) - 1;
        const pose: ActorView['pose'] = name && { name, progress };
        const flash = Math.max(0, 1 - ((clock * 1.3) % 3));
        for (const [index, { body, sway }] of bodies.entries()) {
            if (clock % 6 < 3) body.position.x += 0.01;
            body.position.z = index * 2;
            sway?.(clock, 1 / FRAMES, flash, pose, 0.7);
        }
    };
    return measure(model.name, draw, scene);
};

const models = new Map<string, Model>();
for (const { model } of Object.values(content.actors)) if (model) models.set(model.name, model);
// Every body that players can have, too.
for (const [kind, { bodies }] of Object.entries((content as Content).classes ?? {}))
    for (const body of bodies) {
        const { model } = getActorDef(content, { kind, body });
        if (model) models.set(model.name, model);
    }
/** Measures those with names once more, by where in the code their garbage comes from. */
async function listFunctions(): Promise<void> {
    type Node = Awaited<ReturnType<typeof stop>>['profile']['head'];
    const session = new Session();
    session.connect();
    const stop = () => session.post('HeapProfiler.stopSampling');
    for (const [name, again] of [
        ...[...models.values()].map((model) => [model.name, () => measureBody(model)] as const),
        ...styles.map((style) => [style, () => measureEffect(style)] as const),
    ]) {
        if (!positionals.includes(name)) continue;
        await session.post('HeapProfiler.startSampling', {
            samplingInterval: 4096,
            includeObjectsCollectedByMajorGC: true,
            includeObjectsCollectedByMinorGC: true,
        });
        again();
        const { profile } = await stop();
        const sizes = new Map<string, number>();
        const add = ({ callFrame, selfSize, children }: Node) => {
            const file = callFrame.url.split('/').at(-1);
            const place = `${callFrame.functionName || 'unnamed'} ${file}:${callFrame.lineNumber + 1}`;
            sizes.set(place, (sizes.get(place) ?? 0) + selfSize);
            children.forEach(add);
        };
        add(profile.head);
        const all = [...sizes.values()].reduce((sum, size) => sum + size, 0);
        console.log(`\n${name}`);
        for (const [place, size] of [...sizes].sort(([, a], [, b]) => b - a).slice(0, 12))
            console.log(`${((size / all) * 100).toFixed(0).padStart(5)}%  ${place}`);
    }
    session.disconnect();
    console.log();
}

const isWanted = (name: string) => positionals.length === 0 || positionals.includes(name);
const styles: EffectStyle[] = [
    ...(Object.keys(EFFECT_SECONDS) as EffectStyle[]),
    ...Object.keys(skillEffects).map(getCustomStyle),
];
const measured = [
    // What measuring itself makes, for comparison.
    measure('nothing', () => undefined, new THREE.Scene()),
    ...[...models.values()].filter(({ name }) => isWanted(name)).map(measureBody),
    ...styles.filter(isWanted).map(measureEffect),
];
if (values.where) await listFunctions();
console.log(`${MANY} of each at ${FRAMES} frames per second\n\nMB/s     looks     name`);
for (const { name, megabytes, looks } of measured.sort((a, b) => b.megabytes - a.megabytes))
    console.log(`${megabytes.toFixed(1).padStart(6)}   ${looks}  ${name}`);
