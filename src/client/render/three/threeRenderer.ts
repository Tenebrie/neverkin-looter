import { createCarriedLight } from './carriedLight.ts';
import { createCameraLag } from './cameraLag.ts';
import * as THREE from 'three/webgpu';
import type { ActorModel, CreateRenderer, ViewCamera } from '../renderer.ts';
import { createFrameCapture } from '../frameCapture.ts';
import type { BuiltActor, Seat } from './actorModels.ts';
import { SADDLE_SEAT } from './garments/beastGarments.ts';
import type { BodyShape } from './bodyShape.ts';
import { measureShape } from './bodyShape.ts';
import type { Touchable } from './contacts.ts';
import { createContacts } from './contacts.ts';
import type { Hands } from './stage.ts';
import { findKickingFeet } from './kickingFeet.ts';
import { findLandings } from './landingFeet.ts';
import { getWeaponEnd } from './weaponEnd.ts';
import { createActorModel, measureBody, placeBody } from './actorModels.ts';
import { createActorBars } from './actorBars.ts';
import type { CoatAmounts } from './bodyCoats.ts';
import { advanceCoats, coatBody, createCoatAmounts, takeApart } from './bodyCoats.ts';
import { createBodyGhosts } from './bodyGhosts.ts';
import { createBodyOutline } from './bodyOutline.ts';
import { discardObject, setAside } from './discardObject.ts';
import { createDropModels } from './dropModels.ts';
import { createEffects } from './effects.ts';
import type { PlacedLight } from './lightPool.ts';
import { readInsideTriangles } from './insideTriangles.ts';
import { createLightPool } from './lightPool.ts';
import { useOnlyLitLights } from './lighting.ts';
import { loadModelFiles } from './modelFiles.ts';
import { createPlaces } from './places.ts';
import { loadSurfacePictures } from './surfacePictures.ts';
import { createPassTimer } from './passTimer.ts';
import { createPost } from './postProcessing.ts';
import { listMixes } from '../mixes.ts';
import { profiler } from '../../profiler/profiler.ts';
import type { Folding } from './foldedBodies.ts';
import { createFolding } from './foldedBodies.ts';
import { knockBody } from './tippedBodies.ts';
import { tunable } from '../../tuning.ts';
import type { BuiltWorn } from './builtWorn.ts';
import { dressActor, getWornKey } from './wornModels.ts';

const cameraDistance = tunable('camera.distance', 23.854, {
    least: 5,
    most: 80,
    help: 'How far the camera is from our character',
});
const cameraLag = tunable('camera.lag', 0.1, {
    least: 0,
    most: 0.6,
    help: 'How many seconds the camera is behind our character, so that sudden moves don’t jolt it. At 0 it never is',
});
const cameraAngle = tunable('camera.angle', 56.976, {
    least: 5,
    most: 89,
    help: 'How steeply it looks down, in degrees',
});
const cameraFov = tunable('camera.fov', 40, {
    least: 10,
    most: 100,
    help: 'How much it sees from top to bottom, in degrees',
});
/** The closest look at our character: from how far, how steeply, and at what height of them. */
const CLOSE = { distance: 6, angle: 20, height: 1.15 };
/** The part of the way there that is left after a second. */
const ZOOM_LEFT = 0.0005;
/** Bodies are made for a jolt from 0 to 1, and still look whole with this much. */
const MOST_JOLT = 1.4;
/** How much less a body trembles as it is held by a hit, with the camera as close as it gets. */
const TREMBLES_LESS = 0.6;
/** The longest step effects take at once, if time jumps or the game was stalled. */
const MAX_STEP = 0.1;

/** Lit 3D view. Simulation (x, y) maps to three.js (x, z). */
export const createThreeRenderer: CreateRenderer = async (host, { content, isWet = false }) => {
    readInsideTriangles();
    const renderer = new THREE.WebGPURenderer({
        antialias: true,
        // Only the finished picture goes to the screen. The scene has a depth of its own.
        depth: false,
        trackTimestamp: true,
    });
    renderer.shadowMap.enabled = true;
    host.append(renderer.domElement);
    const frames = createFrameCapture(renderer.domElement);

    const scene = new THREE.Scene();
    useOnlyLitLights(renderer, scene);
    const [files, surfaces] = await Promise.all([loadModelFiles(content), loadSurfacePictures()]);
    const places = createPlaces(scene, content, files, surfaces, { isWet }, (object) =>
        friendlyOutline.forget(object),
    );
    const lightPool = createLightPool(scene);
    const { glow, createMaterial } = places;

    const camera = new THREE.PerspectiveCamera(cameraFov.value, 1, 0.1, 200);
    /** Where the camera is, as seen from whoever it follows. */
    const cameraOffset = new THREE.Vector3();
    const straight = new THREE.Quaternion();
    /** Follows what is tuned. Without a change, it does nothing. */
    let placedBy = '';
    /** How close it is, from 0 for as far as in play to 1, and where it is going. */
    let closeness = 0;
    let wantedCloseness = 0;
    const adjustCamera = () => {
        const near = closeness * closeness * (3 - 2 * closeness);
        const distance = cameraDistance.value * (CLOSE.distance / cameraDistance.value) ** near;
        const angle = cameraAngle.value + (CLOSE.angle - cameraAngle.value) * near;
        const height = CLOSE.height * near;
        const fov = cameraFov.value;
        const by = `${distance} ${angle} ${fov}`;
        if (by === placedBy) return;
        placedBy = by;
        const steep = THREE.MathUtils.degToRad(angle);
        cameraOffset.set(0, height + Math.sin(steep) * distance, Math.cos(steep) * distance);
        camera.position.copy(cameraOffset);
        camera.lookAt(0, height, 0);
        straight.copy(camera.quaternion);
        camera.fov = fov;
        camera.updateProjectionMatrix();
    };
    adjustCamera();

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
            /** How much of each coat it has by now, see `coatBody`. */
            coats: CoatAmounts;
            /** What it lights the ground around it with. */
            shine: ReturnType<typeof createCarriedLight>;
            /** Its own materials and those of what it wears, which all light up when it is hit. */
            lit: readonly THREE.MeshStandardNodeMaterial[];
            /** Around the body and what it wears, in the body's own space, see `measureBody`. */
            extent: THREE.Box3;
            /** Bends it when it is hit, if it can. */
            folding: Folding | undefined;
            /** What attacks can meet, once anyone asks. */
            shape?: BodyShape | undefined;
        }
    >();
    /** The shapes of those who wear nothing, which only have to be measured once for each kind. */
    const bareShapes = new WeakMap<ActorModel, BodyShape>();
    const findTouchable = (id: number): Touchable | undefined => {
        const model = models.get(id);
        if (!model) return undefined;
        const { body, height, source, anchors } = model;
        if (!model.shape) {
            const known = model.worn.length === 0 ? bareShapes.get(source) : undefined;
            const { mainHand, offHand } = anchors ?? {};
            model.shape =
                known ??
                measureShape(body, height, (part) => part === mainHand || part === offHand);
            if (model.worn.length === 0) bareShapes.set(source, model.shape);
        }
        return { body, height, shape: model.shape };
    };
    const contacts = createContacts(findTouchable);
    const [seatAt, seatAhead] = [new THREE.Vector3(), new THREE.Vector3()];
    /** Where one sits on someone's back, as it was drawn in this frame. */
    const findSeat = ({ anchors }: Pick<BuiltActor, 'anchors'>): Seat | undefined => {
        const back = anchors?.back;
        if (!back) return undefined;
        back.updateWorldMatrix(true, false);
        const { x, y, z } = seatAhead.set(1, 0, 0).transformDirection(back.matrixWorld);
        const at = back.localToWorld(seatAt.set(...SADDLE_SEAT));
        return { at, turn: Math.atan2(-z, x), pitch: Math.asin(Math.max(-1, Math.min(1, y))) };
    };
    const hands: Hands = {
        findWeaponEnd: (id, facing, hand) => getWeaponEnd(models.get(id)?.anchors, facing, hand),
        findSweep: (id, isLeft) => models.get(id)?.getSweep?.(isLeft),
        findKick: (id, facing) => findKickingFeet(models.get(id)?.feet ?? [], facing),
        findLandings(id, slot, before) {
            const { feet = [], getFeetDown } = models.get(id) ?? {};
            return findLandings(feet, getFeetDown?.() ?? [], slot, before);
        },
    };
    const drops = createDropModels(scene, glow);
    const bars = createActorBars(scene);
    const ghosts = createBodyGhosts(scene);
    /** Around whoever is aimed at, in the colour that the view gives them, and around people to talk to. */
    const outline = createBodyOutline(0xffffff);
    const friendlyOutline = createBodyOutline(0xffe2a8);
    /** Above whoever it follows, or where a picture asks for, see `gameConfig.camera`. */
    const placeCamera = (focus: { x: number; y: number }, asked: ViewCamera | undefined) => {
        const view = window.gameConfig?.camera ?? asked;
        adjustCamera();
        const [x, z] = window.gameConfig?.camera?.at ?? [focus.x, focus.y];
        camera.position.set(x, 0, z).add(view ? from.set(...view.from) : cameraOffset);
        if (view) camera.lookAt(x, view.height, z);
        else camera.quaternion.copy(straight);
        camera.updateMatrixWorld();
    };
    const from = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pointer = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const inPlace = new THREE.Matrix4();
    const corner = new THREE.Vector4();
    const onScreen = new THREE.Matrix4();

    await renderer.init();
    const effects = createEffects(
        ...([scene, camera, places.light, places.getPaving, listMixes(content)] as const),
    );
    const post = createPost(renderer, scene, camera);
    const passTimer = createPassTimer(renderer, scene);
    /** Reused, to tell the colour of a glow. */
    const glowing = new THREE.Color();
    // Preparing a shader takes long enough to notice, so one of every actor is drawn while loading, as
    // `places.ts` does with everything else. They stay around, or the shaders would be thrown away.
    const samples = new THREE.Group();
    for (const { model, radius } of Object.values(content.actors))
        if (model) samples.add(createActorModel(model, radius, glow).body);
    outline.prepare(samples);
    friendlyOutline.prepare(places.samples);
    samples.position.y = -50;
    samples.traverse((child) => (child.frustumCulled = false));
    scene.add(samples);
    let isFirstFrame = true;
    const follow = createCameraLag();

    let lastTime = 0;
    let clock = 0;
    const usesWebGpu = renderer.backend instanceof THREE.WebGPUBackend;

    return {
        name: usesWebGpu ? 'three, WebGPU' : 'three, WebGL 2',

        zoom(by) {
            wantedCloseness = Math.min(1, Math.max(0, wantedCloseness + by));
        },

        render({
            time,
            focus,
            rift,
            isInRift,
            mood,
            entities,
            drops: dropViews,
            actors,
            areas,
            effects: shown,
            lockOn,
            toppled = [],
            dimmed,
            camera: askedCamera,
            wornLook,
            auras = [],
        }) {
            const step = Math.min(Math.max(time - lastTime, 0), MAX_STEP);
            clock += step;
            const left = wantedCloseness - closeness;
            closeness =
                Math.abs(left) < 0.001
                    ? wantedCloseness
                    : closeness + left * (1 - ZOOM_LEFT ** step);
            lastTime = time;
            const followed = follow(focus, step, cameraLag.value);
            placeCamera(followed, askedCamera);
            profiler.time('places', () => {
                places.show(
                    { rift, isInRift, entities, focus, drops: dropViews, toppled, actors, dimmed },
                    clock,
                    step,
                    camera,
                );
                drops.show(dropViews, clock);
            });
            profiler.begin('bodies');
            advanceCoats(clock);
            const lights: PlacedLight[] = [];
            const unused = new Set(models.keys());
            let outlined: { body: THREE.Object3D; color: number } | undefined;
            // Riders after their mounts, as they sit where those are by now.
            const inOrder = [...actors].sort(
                (a, b) => Number(a.ridesOn !== undefined) - Number(b.ridesOn !== undefined),
            );
            for (const {
                id,
                model: source,
                position,
                facing,
                health = 1,
                healthGhost = health,
                barrier,
                meter,
                resource,
                claimed,
                barsShown,
                flash = 0,
                pose,
                recoil,
                lift: rises = 0,
                radius = 0,
                size = 1,
                tint,
                barColor,
                glow: shine,
                coats = {},
                still = false,
                ghost,
                worn = [],
                dress,
                state,
                outline: outlineColor,
                ridesOn,
                light: carried,
                gone = 0,
            } of inOrder) {
                unused.delete(id);
                let model = models.get(id);
                // Players can change their class.
                if (model && model.source !== source) {
                    outline.forget(model.body);
                    discardObject(model.body);
                    model = undefined;
                }
                if (!model) {
                    const built = createActorModel(source, radius, glow);
                    model = {
                        ...built,
                        source,
                        folding: built.folds && createFolding(built.folds),
                        worn: [],
                        wearing: '',
                        lit: [],
                        coats: createCoatAmounts(),
                        shine: createCarriedLight(),
                        extent: new THREE.Box3(),
                    };
                    models.set(id, model);
                    scene.add(model.body);
                }
                const wearing = getWornKey(worn);
                if (wearing !== model.wearing || model.lit.length === 0) {
                    model.wearing = wearing;
                    outline.forget(model.body);
                    dressActor(model, worn, createMaterial);
                    measureBody(model.body, model.extent);
                    model.shape = undefined;
                }
                const mount = ridesOn === undefined ? undefined : models.get(ridesOn);
                const seat = mount && findSeat(mount);
                // Whoever sits stays there, whatever they do.
                const lift = seat ? 0 : rises;
                placeBody(model, position, facing, radius, seat ? undefined : pose);
                model.body.position.y += lift;
                model.body.scale.set(size, model.body.scale.y * size, size);
                model.body.rotation.z += lift * 0.35;
                // Flatten the dead.
                if (health <= 0) model.body.scale.y = 0.2 * size;
                const stands = { foot: model.body.position.y, height: model.height * size };
                coatBody(model.lit, model.coats, coats, stands, step);
                for (const { emissive } of model.lit) {
                    // The same colour as its health bar, but only a hint of it.
                    if (tint === undefined) emissive.setScalar(0);
                    else emissive.setHex(tint).multiplyScalar(0.3);
                    if (shine)
                        emissive.add(
                            glowing.setHex(shine.color).multiplyScalar(shine.strength * 0.4),
                        );
                    emissive.addScalar(flash * 0.7);
                }
                if (outlineColor !== undefined)
                    outlined = { body: model.body, color: outlineColor };
                model.sit?.(seat);
                model.aim?.(pose?.aimsAt === undefined ? 0 : contacts.findSlope(id, pose.aimsAt));
                // Whoever is held still keeps the pose they were caught in.
                const thrown = recoil ? Math.hypot(recoil.flinch.x, recoil.flinch.y) : 0;
                const jolt = Math.min(MOST_JOLT, Math.max(Math.min(1, flash), thrown));
                model.folding?.undo();
                if (!still) model.sway?.(clock, step, jolt, pose, health, dress, state);
                // After its feet were placed, or it would seem to walk.
                const knocked = recoil && findTouchable(id);
                model.folding?.bend(recoil?.fold, step);
                // Seen from close up, less is as much.
                const trembles = 1 - TREMBLES_LESS * closeness;
                if (knocked) knockBody(model.body, recoil, knocked.shape, trembles);
                if (ghost === undefined) ghosts.forget(id);
                else ghosts.follow(id, model.body, ghost, clock);

                // Neither a bar nor a light for what is only left to look at.
                if (gone > 0) {
                    takeApart(model.body, { ...stands, gone });
                    continue;
                }
                const bearer = {
                    x: position.x,
                    z: position.y,
                    facing,
                    height: model.height * size,
                };
                const light = model.shine(model.light, carried, bearer, step);
                if (light) lights.push(light);

                bars.add({
                    x: position.x,
                    // Above that of whoever carries them.
                    height:
                        (mount?.height ?? model.height + (model.crest ?? 0)) * size +
                        (mount ? 0.8 : 0.5) +
                        lift,
                    z: position.y,
                    scale: Math.sqrt(size),
                    color: tint ?? barColor ?? model.color,
                    health,
                    healthGhost,
                    ...(barrier !== undefined && { barrier }),
                    ...(meter && { meter }),
                    ...(resource && { resource }),
                    ...(claimed !== undefined && { claimed }),
                    ...(barsShown !== undefined && { barsShown }),
                });
            }
            for (const id of unused) {
                const model = models.get(id);
                if (model) {
                    outline.forget(model.body);
                    discardObject(model.body);
                }
                models.delete(id);
                ghosts.forget(id);
            }

            bars.flush();
            if (!isFirstFrame) setAside(samples);
            outline.show(outlined?.body, outlined?.color);
            const pointedAt = entities.find((entity) => entity.isPointedAt);
            friendlyOutline.show(pointedAt && places.find(pointedAt.id)?.object);
            isFirstFrame = false;
            ghosts.advance(clock);
            lightPool.show(lights, focus);
            profiler.end();

            const { shake, waves, air } = profiler.time('effects', () =>
                effects.show(
                    clock,
                    { focus, areas, effects: shown, ...(lockOn && { lockOn }) },
                    hands,
                    contacts,
                ),
            );

            // Aiming uses the camera too, so put it back right after drawing.
            const sway = (speed: number) =>
                Math.sin(clock * speed) + Math.sin(clock * speed * 1.7 + 2);
            camera.position.x += sway(47) * shake * 0.35;
            camera.position.z += sway(53) * shake * 0.35;
            camera.rotateZ(sway(41) * shake * 0.012);
            camera.updateMatrixWorld();
            passTimer.time(() =>
                post.render(waves, shake, air, mood, { look: wornLook, auras, focus, step }),
            );
            frames.take();
            placeCamera(followed, askedCamera);
        },

        capture: () => frames.capture(),

        getFeetDown: (entityId) => models.get(entityId)?.getFeetDown?.(),
        getSweep(entityId, isLeft, facing) {
            const way = hands.findSweep(entityId, isLeft);
            if (way === undefined) return undefined;
            const tip = hands.findWeaponEnd(entityId, facing, isLeft ? 'offHand' : undefined)?.tip;
            const body = models.get(entityId)?.body.position;
            const points = tip && body && Math.atan2(tip.z - body.z, tip.x - body.x);
            return { way, points };
        },

        // The corners of the box around its body, where the body last stood. Those behind the camera would
        // come out mirrored, so they don't count, and without any others it is nowhere on the screen.
        getScreenBounds(entityId) {
            const model = models.get(entityId);
            const extent = model?.extent ?? places.find(entityId)?.extent;
            if (!extent || extent.isEmpty()) return undefined;
            const { min, max } = extent;
            const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
            const { innerWidth, innerHeight } = window;
            // That of an entity is in the world already.
            onScreen
                .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
                .multiply(model?.body.matrixWorld ?? inPlace);
            for (let index = 0; index < 8; index++) {
                corner
                    .set(
                        index & 1 ? max.x : min.x,
                        index & 2 ? max.y : min.y,
                        index & 4 ? max.z : min.z,
                        1,
                    )
                    .applyMatrix4(onScreen);
                // How far it is in front of the camera.
                if (corner.w < camera.near) continue;
                const x = ((corner.x / corner.w + 1) / 2) * innerWidth;
                const y = ((1 - corner.y / corner.w) / 2) * innerHeight;
                bounds.left = Math.min(bounds.left, x);
                bounds.right = Math.max(bounds.right, x);
                bounds.top = Math.min(bounds.top, y);
                bounds.bottom = Math.max(bounds.bottom, y);
            }
            return bounds;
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
