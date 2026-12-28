import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { ActorView, HatName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { hatModels } from './hatModels.ts';
import { dressActor } from './wornModels.ts';

// The heads of the bird people: what their crests say, how their necks bend, and how still they hold their heads.

const STEP = 1 / 60;
const TO = new THREE.Vector3();
const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const BIRDS = ['birdDancer', 'birdHexdealer', 'birdWarden'] as const;
type BirdName = (typeof BIRDS)[number];

interface Moment {
    speed?: number;
    turn?: number;
    flash?: number;
    pose?: ActorView['pose'];
}

function createBird(name: BirdName, hat?: HatName) {
    const model = {
        ...createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0)),
        worn: [],
        lit: [],
    };
    if (hat) dressActor(model, [{ name: hat, color: 0x808080, slot: 'head' }], createMaterial);
    const find = (wanted: string) => {
        const found = model.body.getObjectByName(wanted);
        if (!(found instanceof THREE.Mesh)) throw new Error(`No ${wanted}`);
        return found as THREE.Mesh;
    };
    const { headParts } = model;
    if (!headParts?.tail || !headParts.crest) throw new Error('No head');
    let clock = 0;
    return {
        rises: model.crest ?? 0,
        ...{ body: model.body, head: headParts.all, headParts, crest: find('crest') },
        neck: find('neck'),
        live(seconds: number, act: (time: number) => Moment, look?: () => void) {
            for (let time = 0; time < seconds; time += STEP) {
                const { speed = 0, turn = 0, flash = 0, pose } = act(time);
                model.body.position.x += speed * STEP;
                model.body.rotation.y = turn;
                model.sway?.((clock += STEP), STEP, flash, pose, 1, { worn: 1, isChanged: false });
                model.body.updateMatrixWorld(true);
                look?.();
            }
        },
    };
}
type Bird = ReturnType<typeof createBird>;

const isInSight = (one: THREE.Object3D): boolean =>
    one.visible && (one.parent === null || isInSight(one.parent));

/** How high over the middle of the head a crest reaches, in metres. */
function measureCrest({ crest }: Bird): number {
    const { array } = crest.geometry.getAttribute('position');
    return Math.max(...Array.from(array).filter((_, index) => index % 3 === 1));
}
const FIGHTING: Moment = {
    pose: { name: 'slash', progress: -0.5, lasts: { windup: 0.3, recovery: 0.4 } },
};

describe.each(BIRDS)('the crest of a %s', (name) => {
    const measureAfter = (moment: Moment) => {
        const bird = createBird(name);
        bird.live(1.2, () => moment);
        return measureCrest(bird);
    };
    it('is flat in a run, half up at rest, and up in a fight', () => {
        const [running, resting, fighting] = [{ speed: 7 }, {}, FIGHTING].map(measureAfter) as [
            number,
            number,
            number,
        ];
        expect(resting).toBeGreaterThan(running + 0.02);
        expect(fighting).toBeGreaterThan(resting + 0.02);
    });
    it('rises when she is hit, and stays up for a while', () => {
        const bird = createBird(name);
        bird.live(1, () => ({}));
        const before = measureCrest(bird);
        bird.live(0.3, (time) => ({ flash: Math.max(0, 1 - time * 6) }));
        expect(measureCrest(bird)).toBeGreaterThan(before + 0.03);
        bird.live(0.7, () => ({}));
        expect(measureCrest(bird)).toBeGreaterThan(before + 0.02);
    });
    it('rises no further over her than it says, for the health bar', () => {
        const bird = createBird(name);
        const box = new THREE.Box3();
        let [crest, rest] = [0, 0];
        bird.live(
            1.5,
            () => FIGHTING,
            () => {
                crest = Math.max(crest, box.setFromObject(bird.crest, true).max.y);
                bird.head.getWorldPosition(TO);
                rest = Math.max(rest, TO.y);
            },
        );
        // From the middle of her head, which is this much below its top.
        const over = crest - rest - 0.15;
        expect(over).toBeGreaterThan(0.1);
        expect(over).toBeLessThan(bird.rises);
    });
    it.each(Object.entries(hatModels))('makes room for a %s', (hat, { hides }) => {
        const bird = createBird(name, hat as HatName);
        const { tucked } = bird.headParts.tail ?? {};
        if (!tucked) throw new Error('Nothing to tuck');
        const hasRoom = hides === 'nothing';
        expect(isInSight(bird.crest)).toBe(hasRoom);
        // Some of it hangs out behind instead, but not out of what is closed.
        expect(isInSight(tucked)).toBe(!hasRoom && hides !== 'head');
    });
});

/** The middles of the rings of a neck, from the chest up. Each is a tenth of the corners of its skin, which come first. */
function findJoints({ neck }: Bird): THREE.Vector3[] {
    const position = neck.geometry.getAttribute('position');
    const [sides, corners] = [10, 6];
    return Array.from({ length: 10 }, (_, ring) => {
        const middle = new THREE.Vector3();
        // The first corner of every face is on the lower ring.
        for (let side = 0; side < sides; side++)
            middle.add(
                new THREE.Vector3().fromBufferAttribute(position, (ring * sides + side) * corners),
            );
        return middle.divideScalar(sides);
    });
}
const listBends = (joints: readonly THREE.Vector3[]) =>
    joints.slice(1, -1).map((joint, index) => {
        const [before, after] = [joints[index] ?? joint, joints[index + 2] ?? joint];
        const [into, out] = [joint.clone().sub(before), after.clone().sub(joint)];
        // Ahead or back, seen from her right.
        return Math.atan2(into.x * out.y - into.y * out.x, into.dot(out));
    });

it('has a neck bent in an S, over many joints', () => {
    const bird = createBird('birdWarden');
    bird.live(0.1, () => ({}));
    const bends = listBends(findJoints(bird));
    expect(bends.filter((bend) => bend > 0.01).length).toBeGreaterThanOrEqual(2);
    expect(bends.filter((bend) => bend < -0.01).length).toBeGreaterThanOrEqual(2);
    // No joint does it alone.
    expect(Math.max(...bends.map(Math.abs))).toBeLessThan(0.3);
});

/** Which way a head looks in the world, as `rotation.y`. */
const getYaw = ({ head }: Bird) => {
    TO.set(1, 0, 0).transformDirection(head.matrixWorld);
    return Math.atan2(-TO.z, TO.x);
};

it('keeps the neck in the head, whatever she does', () => {
    const bird = createBird('birdWarden');
    const [top, middle] = [new THREE.Vector3(), new THREE.Vector3()];
    const follow = () => {
        top.copy(findJoints(bird).at(-1) ?? top);
        bird.neck.localToWorld(top);
        bird.head.getWorldPosition(middle);
        expect(top.distanceTo(middle)).toBeLessThan(0.17);
    };
    bird.live(1, (time) => ({ turn: Math.floor(time / 0.3) % 2 ? 2.6 : 0 }), follow);
    bird.live(1, () => ({ speed: 7 }), follow);
    bird.live(1, () => FIGHTING, follow);
});

it('holds her head still for a small turn, and then comes along all at once', () => {
    const bird = createBird('birdWarden');
    const looks: number[] = [];
    // In a fight she looks where she aims. This is about her walking, when she doesn't look around by herself.
    const turning = (time: number) => ({ speed: 2, turn: time * 0.8 });
    bird.live(1.5, () => ({ speed: 2 }));
    bird.live(1.5, turning, () => looks.push(getYaw(bird)));
    const speeds = looks.slice(1).map((look, index) => (look - (looks[index] ?? 0)) / STEP);
    const settled = speeds.slice(20);
    // The body turns by 0.8 a second all along.
    expect(Math.min(...settled)).toBeLessThan(0.25);
    expect(Math.max(...settled)).toBeGreaterThan(1.6);
    expect(Math.abs((looks.at(-1) ?? 0) - 1.2)).toBeLessThan(0.3);
});

it('looks around while she stands, and never jumps', () => {
    const bird = createBird('birdDancer');
    const looks: number[] = [];
    bird.live(
        20,
        () => ({}),
        () => looks.push(getYaw(bird)),
    );
    expect(Math.max(...looks)).toBeGreaterThan(0.25);
    expect(Math.min(...looks)).toBeLessThan(-0.25);
    const steps = looks.slice(1).map((look, index) => Math.abs(look - (looks[index] ?? 0)));
    // A jerk of the whole way from one side to the other takes this long, whichever look comes up.
    expect(Math.max(...steps)).toBeLessThan(0.3);
});
