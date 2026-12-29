// Runs in the browser: the place where bodies show how they move, and the bodies themselves, for
// moveSheetPage.mjs and moveStagePage.mjs.
import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { createActorModel } from '/src/client/render/three/actorModels.ts';
import { discardObject } from '/src/client/render/three/discardObject.ts';
import { dressActor } from '/src/client/render/three/wornModels.ts';
import { createShownPose } from '/src/client/shownPose.ts';
import { content } from '/src/content/gameContent.ts';
import { outfits } from '/src/content/allOutfits.ts';

/** How fast someone runs, in metres a second. */
export const RUN = 7;
/** As in threeRenderer.ts: how steeply the game's camera looks down, in degrees. */
const GAME_ANGLE = 57;
/** Looked at from their right, from the front, where arms clip most visibly, and from the game's camera while they face a little towards it. */
export const VIEWS = {
    side: { steep: 4, around: 0 },
    front: { steep: 12, around: Math.PI / 2 },
    game: { steep: GAME_ANGLE, around: -0.7 },
};
/** For an arm behind their back: from their left, from behind, and from the game's camera while they go away from it. */
export const VIEWS_BEHIND = {
    side: { steep: 4, around: Math.PI },
    behind: { steep: 12, around: -Math.PI / 2 },
    game: { steep: GAME_ANGLE, around: Math.PI + 0.7 },
};
const NO_GLOW = vec3(0);
const createMaterial = (color) => {
    const material = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.6 });
    material.emissiveNode = NO_GLOW;
    return material;
};

/** A floor with light on it. `room` is how far from the middle there are shadows. */
export function createMoveScene(room) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2b3440);
    scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x4a4038, 2.2));
    const sun = new THREE.DirectionalLight(0xffe6c4, 3.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    // As in places.ts, or else everything small would have ragged shadows on itself.
    sun.shadow.normalBias = 0.06;
    Object.assign(sun.shadow.camera, { left: -room, right: room, top: room, bottom: -room });
    scene.add(sun, sun.target);
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2),
        new THREE.MeshStandardNodeMaterial({ color: 0x4d5a62, roughness: 1 }),
    );
    floor.receiveShadow = true;
    // Lines half a metre apart, which show whether feet slide.
    const lines = new THREE.GridHelper(80, 160, 0x7b8a94, 0x64727c);
    lines.position.y = 0.002;
    scene.add(floor, lines);
    return {
        scene,
        /** Has the camera look at a spot from one of the `VIEWS`, so that `tall` metres fit in. */
        look(camera, { steep, around }, { x, z }, { tall, middle }) {
            const angle = THREE.MathUtils.degToRad(steep);
            const distance = tall / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
            camera.position
                .set(
                    Math.sin(around) * Math.cos(angle),
                    Math.sin(angle),
                    Math.cos(around) * Math.cos(angle),
                )
                .multiplyScalar(distance)
                .add(new THREE.Vector3(x, middle, z));
            camera.lookAt(x, middle, z);
            sun.position.set(x + 2, 7, z + 4);
            sun.target.position.set(x, 0, z);
        },
    };
}

export const isDeer = (body) => body.startsWith('dryad') || body.startsWith('witchDeer');

/** What garments and hats are shown in, one after the other. */
const DYES = [0x4b5a72, 0x7a4a3c, 0x5c6b45, 0x8a7443];

/** What someone wears by one name: every piece of an outfit in its own colours, or a garment or hat in those of the `index`. */
const listWorn = (name, index) =>
    Object.hasOwn(outfits, name)
        ? Object.values(outfits[name].items).flatMap(({ wornModel, wornOn }) =>
              (wornOn === 'hooves' ? ['frontHooves', 'hindHooves'] : [wornOn]).map((slot) => ({
                  ...wornModel,
                  slot,
              })),
          )
        : [{ name, color: DYES[index % DYES.length] }];

/** The monster of that kind in the game, such as `grunt`, if there is one. */
export const findMonster = (kind) => {
    const actor = Object.hasOwn(content.actors, kind) ? content.actors[kind] : undefined;
    return actor?.team === 'monsters' && actor.model ? actor : undefined;
};

/** A body by the name of its model, such as `birdDancer`, a monster by its kind, or `birdDancer:lifelike` for a bird with other eyes, with these weapons in hand, or none. `wears` are names of garments, hats and outfits. */
export function createMovingBody(scene, body, weapon, offWeapon, wears = []) {
    const [name, eyes] = body.split(':');
    const source = findMonster(name)?.model ?? {
        ...{ name, color: 0x6fca4f, height: isDeer(name) ? 3.1 : 2 },
        ...(eyes && { eyes }),
    };
    let made;
    try {
        made = createActorModel(source, 0.5, NO_GLOW);
    } catch (error) {
        throw new Error(`Is there a body ${body}? ${error.message}`, { cause: error });
    }
    const model = { ...made, worn: [], lit: [] };
    const shown = createShownPose();
    const dress = (name, isLeft) => {
        if (!name) return [];
        shown.show({ weapon: name, isLeft });
        return shown.apply({ worn: [] }, 0).worn;
    };
    const clothes = wears.flatMap(listWorn);
    const held = [...dress(weapon, false), ...dress(offWeapon, true)];
    dressActor(model, [...clothes, ...held], createMaterial);
    scene.add(model.body);
    return {
        model,
        dispose() {
            discardObject(model.body);
        },
    };
}
