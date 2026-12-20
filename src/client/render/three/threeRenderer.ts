import * as THREE from 'three/webgpu';
import { materialColor, materialEmissive } from 'three/tsl';
import type { ActorModel, CreateRenderer, WornModel } from '../renderer.ts';
import { layerBar } from '../../barGhosts.ts';
import type { BuiltActor } from './actorModels.ts';
import { createActorModel, disposeActorModel, fillBar, placeBody } from './actorModels.ts';
import { createDropModels } from './dropModels.ts';
import { createEffects } from './effects.ts';
import type { PlacedLight } from './lightPool.ts';
import { createLightPool } from './lightPool.ts';
import { createPlaces } from './places.ts';
import { createPost } from './postProcessing.ts';
import type { BuiltWorn } from './wornModels.ts';
import { wornModels } from './wornModels.ts';

const CAMERA_OFFSET = new THREE.Vector3(0, 20, 13);
/** The longest step effects take at once, if time jumps or the game was stalled. */
const MAX_STEP = 0.1;

/** Lit 3D view. Simulation (x, y) maps to three.js (x, z). */
export const createThreeRenderer: CreateRenderer = async (host, { content }) => {
    const renderer = new THREE.WebGPURenderer({ antialias: true });
    renderer.shadowMap.enabled = true;
    host.append(renderer.domElement);

    const scene = new THREE.Scene();
    const places = createPlaces(scene, content);
    const lightPool = createLightPool(scene);
    // Shared by all actors. With one each, three.js would prepare the shader anew for every monster.
    const glow = materialColor.mul(places.light.onSurface()).add(materialEmissive);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    camera.position.copy(CAMERA_OFFSET);
    camera.lookAt(0, 0, 0);
    const straight = camera.quaternion.clone();

    const resize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', resize);
    resize();
    camera.updateMatrixWorld();

    /** `wearing` says what `worn` was built from. */
    const models = new Map<
        number,
        BuiltActor & {
            source: ActorModel;
            worn: BuiltWorn[];
            wearing: string;
            /** Its own materials and those of what it wears, which all light up when it is hit. */
            lit: readonly THREE.MeshStandardNodeMaterial[];
        }
    >();
    const createMaterial = (color: number) => {
        const material = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.6 });
        material.emissiveNode = glow;
        return material;
    };
    /** Puts on what is worn, after taking off what was. */
    const dress = (
        model: BuiltActor & { worn: BuiltWorn[]; lit: readonly THREE.MeshStandardNodeMaterial[] },
        worn: readonly WornModel[],
    ) => {
        for (const { object } of model.worn) {
            object.removeFromParent();
            object.traverse((child) => {
                if (child instanceof THREE.Mesh) (child.geometry as THREE.BufferGeometry).dispose();
            });
        }
        model.worn = worn.flatMap((wornModel) => {
            const { anchor, build } = wornModels[wornModel.name];
            const place = model.anchors?.[anchor];
            if (!place) return [];
            const built = build(wornModel, createMaterial);
            built.object.traverse((child) => (child.castShadow = child.receiveShadow = true));
            place.add(built.object);
            return [built];
        });
        model.lit = [...model.materials, ...model.worn.flatMap(({ materials }) => materials)];
    };
    const drops = createDropModels(scene, glow);
    const raycaster = new THREE.Raycaster();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pointer = new THREE.Vector2();
    const hit = new THREE.Vector3();

    await renderer.init();
    const effects = createEffects(scene, camera);
    const post = createPost(renderer, scene, camera);
    let lastTime = 0;
    let clock = 0;
    const usesWebGpu = renderer.backend instanceof THREE.WebGPUBackend;

    return {
        name: usesWebGpu ? 'three, WebGPU' : 'three, WebGL 2',

        render({
            time,
            focus,
            rift,
            isInRift,
            entities,
            drops: dropViews,
            actors,
            areas,
            effects: shown,
        }) {
            const step = Math.min(Math.max(time - lastTime, 0), MAX_STEP);
            clock += step;
            lastTime = time;
            places.show({ rift, isInRift, entities, focus }, clock);
            drops.show(dropViews, clock);
            const lights: PlacedLight[] = [];
            const unused = new Set(models.keys());
            for (const {
                id,
                kind,
                model: source,
                position,
                facing,
                health = 1,
                healthGhost = health,
                flash = 0,
                pose,
                lift = 0,
                size = 1,
                tint,
                worn = [],
            } of actors) {
                unused.delete(id);
                const radius = content.actors[kind]?.radius ?? 0;
                let model = models.get(id);
                // Players can change their class.
                if (model && model.source !== source) {
                    disposeActorModel(model);
                    model = undefined;
                }
                if (!model) {
                    model = {
                        ...createActorModel(source, radius, glow),
                        source,
                        worn: [],
                        wearing: '',
                        lit: [],
                    };
                    models.set(id, model);
                    scene.add(model.body, model.bar);
                }
                const wearing = worn.map(({ name, color }) => `${name}:${color}`).join();
                if (wearing !== model.wearing || model.lit.length === 0) {
                    model.wearing = wearing;
                    dress(model, worn);
                }
                placeBody(model, position, facing, radius, pose);
                model.body.position.y += lift;
                model.body.scale.set(size, model.body.scale.y * size, size);
                model.body.rotation.z += lift * 0.35;
                // Flatten the dead.
                if (health <= 0) model.body.scale.y = 0.2 * size;
                for (const { emissive } of model.lit) {
                    // The same colour as its health bar, but only a hint of it.
                    if (tint === undefined) emissive.setScalar(flash * 0.7);
                    else
                        emissive
                            .setHex(tint)
                            .multiplyScalar(0.3)
                            .addScalar(flash * 0.7);
                }
                model.sway?.(clock, step, flash, pose);

                const { light } = model;
                if (light)
                    lights.push({
                        ...light,
                        x: position.x,
                        height: model.height * size + 1.5,
                        z: position.y,
                    });

                const { solid, changing, color } = layerBar(health, healthGhost);
                model.bar.visible = health > 0 && solid < 1;
                model.bar.position.set(position.x, model.height * size + 0.5 + lift, position.y);
                model.bar.scale.setScalar(Math.sqrt(size));
                model.barFill.material.color.setHex(tint ?? model.color);
                model.bar.quaternion.copy(camera.quaternion);
                fillBar(model.barFill, solid);
                fillBar(model.barChange, changing);
                model.barChange.visible = changing > solid;
                model.barChange.material.color.setHex(color);
            }
            for (const id of unused) {
                const model = models.get(id);
                if (model) disposeActorModel(model);
                models.delete(id);
            }

            lightPool.show(lights, focus);

            camera.position.set(focus.x, 0, focus.y).add(CAMERA_OFFSET);
            camera.updateMatrixWorld();
            const { shake, waves } = effects.show(clock, { focus, areas, effects: shown });

            // Aiming uses the camera too, so put it back right after drawing.
            const sway = (speed: number) =>
                Math.sin(clock * speed) + Math.sin(clock * speed * 1.7 + 2);
            camera.position.x += sway(47) * shake * 0.35;
            camera.position.z += sway(53) * shake * 0.35;
            camera.rotateZ(sway(41) * shake * 0.012);
            camera.updateMatrixWorld();
            post.render(waves, shake);
            camera.position.set(focus.x, 0, focus.y).add(CAMERA_OFFSET);
            camera.quaternion.copy(straight);
            camera.updateMatrixWorld();
        },

        toScreen(position, height) {
            hit.set(position.x, height, position.y).project(camera);
            return {
                x: ((hit.x + 1) / 2) * window.innerWidth,
                y: ((1 - hit.y) / 2) * window.innerHeight,
            };
        },

        screenToGround({ x, y }) {
            pointer.set((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2);
            raycaster.setFromCamera(pointer, camera);
            raycaster.ray.intersectPlane(ground, hit);
            return { x: hit.x, y: hit.z };
        },
    };
};
