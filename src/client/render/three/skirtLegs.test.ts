import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { Move } from '../../../sim/vfx.ts';
import type { GarmentName } from '../renderer.ts';
import { createActorModel, placeBody } from './actorModels.ts';
import { createMaterial, gatherFaces, hit, LASTS, STEP } from './testBirds.ts';
import { dressActor } from './wornModels.ts';

// Whether skirts go along with the legs under them, and coats stay under the silk over them.

type Target = ReturnType<typeof gatherFaces>;

/** How long a dodge roll takes, in seconds, and how fast it is, in metres a second. */
const ROLL = { lasts: 0.35, speed: 14 };
/** About as thick as a leg is, in metres. */
const LEG = 0.055;
/** What comes out by less than this can't be seen, and further away than `far` is another side of the skirt. */
const SEEN = { least: 0.005, far: 0.25 };

/** How far `spot` is outside of some cloth around whoever wears it, in metres, or 0 if it is inside, or beside or below it. */
function measureOutside(spot: THREE.Vector3, pelvis: THREE.Object3D, cloth: Target): number {
    // Beside it on the line through the body, which lies down in a roll.
    const middle = pelvis.worldToLocal(spot.clone());
    pelvis.localToWorld(middle.set(0, middle.y, 0));
    const away = spot.clone().sub(middle).setLength(1).add(spot);
    const near = Math.min(...hit(spot, middle, cloth));
    if (near > SEEN.far || near < SEEN.least) return 0;
    return hit(spot, away, cloth).length > 0 ? 0 : near;
}

function createWearer(
    name: 'witch' | 'dancer' | 'birdDancer' | 'birdHexdealer' | 'birdWarden',
    garments: readonly GarmentName[],
) {
    const source = { name, color: 0xffffff, height: 2 };
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    const clothes = garments.map((garment) => ({ name: garment, color: 0x808080, slot: 'torso' }));
    dressActor(model, clothes, createMaterial);
    const legs: THREE.Object3D[] = [];
    const cloths: THREE.Mesh[] = [];
    model.body.traverse((one) => {
        if (one.name === 'thigh' || one.name === 'shin') legs.push(one);
        if (one.name === 'cloth') cloths.push(one as THREE.Mesh);
    });
    const pelvis = legs[0]?.parent;
    if (!pelvis) throw new Error('No legs');
    // Silk hangs from the hips, and all other cloth turns along with the legs.
    const worn = cloths.filter(({ parent }) => parent === pelvis);
    const silk = cloths.filter(({ parent }) => parent !== pelvis);
    let clock = 0;
    const rolled = { x: 0, y: 0 };
    return {
        worn,
        /** Moves her by one frame of a dodge roll, which is this far along, from 0 to 1. */
        roll(progress: number) {
            const pose = { name: 'roll', progress } as const;
            rolled.x += ROLL.speed * STEP;
            placeBody(model, rolled, 0, 0.5, pose);
            model.sway?.((clock += STEP), STEP, 0, pose, 1, { worn: 1, isChanged: false });
            model.body.updateMatrixWorld(true);
        },
        step(speed = 0, move?: Move) {
            model.body.position.x += speed * STEP;
            const since = (clock % 0.74) - LASTS.windup;
            const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
            const pose = move && { name: move, progress, lasts: LASTS };
            model.sway?.((clock += STEP), STEP, 0, pose, 1, { worn: 1, isChanged: false });
            model.body.updateMatrixWorld(true);
        },
        /** How far legs come out through what is worn over them, at most, in metres. */
        measureLegs() {
            const cloth = gatherFaces(worn);
            const spots = legs.flatMap((leg) =>
                Array.from({ length: 64 }, (_, index) => {
                    const angle = ((index % 8) / 8) * Math.PI * 2;
                    const down = 0.06 + 0.05 * Math.floor(index / 8);
                    return leg.localToWorld(
                        new THREE.Vector3(Math.cos(angle) * LEG, -down, Math.sin(angle) * LEG),
                    );
                }),
            );
            return Math.max(...spots.map((spot) => measureOutside(spot, pelvis, cloth)));
        },
        /** How much of the cloth comes out through the silk over it, as a share of its corners. */
        measureSilk() {
            const over = gatherFaces(silk);
            const spots = worn.flatMap((mesh) => {
                const position = mesh.geometry.getAttribute('position');
                return Array.from({ length: position.count }, (_, index) =>
                    mesh.localToWorld(new THREE.Vector3().fromBufferAttribute(position, index)),
                );
            });
            return (
                spots.filter((spot) => measureOutside(spot, pelvis, over) > 0).length / spots.length
            );
        },
    };
}

/** What closes all around, long and short, and two that are open in front. */
const SKIRTS = ['patchworkSkirt', 'kneeSkirt', 'hitchedSkirt', 'splitSkirt', 'longCoat'] as const;

describe.each(['witch', 'birdHexdealer', 'birdWarden'] as const)('on a %s', (name) => {
    /** How much of the time a leg shows, and how far it comes out at most. */
    const watch = (garment: GarmentName, speed: number, move?: Move) => {
        const wearer = createWearer(name, [garment]);
        for (let frame = 0; frame < 20; frame++) wearer.step();
        const found = Array.from({ length: 90 }, () => {
            wearer.step(speed, move);
            return wearer.measureLegs();
        });
        const share = found.filter((one) => one > 0).length / found.length;
        return { share, most: Math.max(...found) };
    };

    it.each(SKIRTS)('keeps legs inside while she stands or strikes: %s', (garment) => {
        for (const move of [undefined, 'slash', 'lunge', 'overhead', 'pirouette'] as const)
            expect(watch(garment, 0, move).most, move).toBeLessThan(0.01);
    });

    it.each(SKIRTS)(
        'lets a leg out for no more than a few frames of a dodge roll and of getting up: %s',
        (garment) => {
            const wearer = createWearer(name, [garment]);
            for (let frame = 0; frame < 20; frame++) wearer.step();
            const found: number[] = [];
            for (let time = 0; time < ROLL.lasts; time += STEP) {
                wearer.roll(time / ROLL.lasts);
                found.push(wearer.measureLegs());
            }
            for (let frame = 0; frame < 20; frame++) {
                wearer.step();
                found.push(wearer.measureLegs());
            }
            // She turns over in a third of a second, and long skirts take a moment to follow.
            expect(found.filter((one) => one > 0.01).length).toBeLessThan(5);
        },
    );

    it.each(SKIRTS)('lets a leg out for no more than a few frames of a run: %s', (garment) => {
        // Where a long skirt is blown against a leg that is far ahead.
        const { share, most } = watch(garment, 7);
        expect(share).toBeLessThan(0.08);
        expect(most).toBeLessThan(0.04);
    });
});

it.each([
    ['birdDancer', 'featheredCoat'],
    ['birdDancer', 'longCoat'],
    ['dancer', 'featheredCoat'],
    ['dancer', 'longCoat'],
] as const)('stays under the silk of a %s, standing, running and striking: %s', (name, coat) => {
    for (const [speed, move] of [[0], [7], [0, 'lunge']] as const) {
        const wearer = createWearer(name, [coat]);
        for (let frame = 0; frame < 20; frame++) wearer.step();
        let most = 0;
        for (let frame = 0; frame < 60; frame++) {
            wearer.step(speed, move);
            most = Math.max(most, wearer.measureSilk());
        }
        expect(most, `${speed} ${move}`).toBeLessThan(0.05);
    }
});

it('settles softly after a run, and then hangs still', () => {
    const wearer = createWearer('birdWarden', ['patchworkSkirt']);
    const [cloth] = wearer.worn;
    if (!cloth) throw new Error('No skirt');
    const read = () => Float32Array.from(cloth.geometry.getAttribute('position').array);
    for (let frame = 0; frame < 60; frame++) wearer.step(7);
    let [last, jump] = [read(), 0];
    for (let frame = 0; frame < 150; frame++) {
        wearer.step();
        const now = read();
        const moved = now.reduce((most, one, at) => Math.max(most, Math.abs(one - last[at]!)), 0);
        // Less and less: never more than 11 cm in a frame, and a millimetre or two once she stands.
        jump = Math.max(jump, moved);
        if (frame > 120) expect(moved, `frame ${frame}`).toBeLessThan(0.003);
        last = now;
    }
    expect(jump).toBeLessThan(0.11);
});
