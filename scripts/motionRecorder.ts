// Has a body do something in Node, frame by frame as in the game, and writes down where its parts are, for
// `measureMoves.ts`. Nothing is drawn. What bends only on the graphics card can't be seen from here.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type * as Three from 'three/webgpu';
import type { ActorDef } from '../src/sim/content.ts';
import type { ActorModel, WeaponName } from '../src/sim/models.ts';
import type { Move } from '../src/sim/vfx.ts';
import type { Place, Tread } from './motionNumbers.ts';
import { NEAR_GROUND } from './motionNumbers.ts';

/** What someone does at a moment. Angles are in radians from straight ahead to their right. */
export interface Act {
    /** How fast they want to go, in metres a second, and which way. */
    speed: number;
    way: number;
    facing: number;
    move?: { name: Move; progress: number };
}

/** What someone does, from standing still on, by the time in seconds. */
export interface Script {
    /** The time of the first frame that counts, and of the last one. A hit is at 0. */
    from: number;
    to: number;
    /** Until `from` they do what they do then, for this long. */
    settles: number;
    lasts: { windup: number; recovery: number };
    act: (time: number) => Act;
}

export interface Recording {
    step: number;
    from: number;
    /** Where the body is, which the game decides, and its parts by name. */
    body: Place[];
    parts: Map<string, Place[]>;
    /** For every foot what it did in every frame, by the name of the foot. */
    feet: Map<string, Tread[]>;
}

/** How fast someone speeds up and slows down, in metres a second for every second, as people do. */
const QUICK = { up: 45, down: 80 };
/** These are no feet, however low they hang. */
const NO_FEET = ['cloth', 'tail', 'wing', 'toe'];
/** Of a shape with very many corners only some are looked at. */
const MOST_CORNERS = 2500;

/** The game's own files that are needed here, from a folder that has its `src`. */
export async function loadGame(folder: string) {
    const load = async (path: string): Promise<unknown> =>
        import(pathToFileURL(join(folder, 'src', path)).href);
    const three = 'client/render/three';
    const [models, worn, game, moves, weapons] = await Promise.all([
        load(`${three}/actorModels.ts`),
        load(`${three}/wornModels.ts`),
        load('content/gameContent.ts'),
        load(`${three}/moves/allMoves.ts`),
        load(`${three}/weaponShapes.ts`),
    ]);
    return {
        ...(models as typeof import('../src/client/render/three/actorModels.ts')),
        ...(worn as typeof import('../src/client/render/three/wornModels.ts')),
        ...(game as typeof import('../src/content/gameContent.ts')),
        ...(moves as typeof import('../src/client/render/three/moves/allMoves.ts')),
        ...(weapons as typeof import('../src/client/render/three/weaponShapes.ts')),
    };
}
export type Game = Awaited<ReturnType<typeof loadGame>>;

/** Whose body it is: an actor of the game, by its kind, or only a model. */
export function findBody(
    { content, ACTOR_MODEL_NAMES }: Game,
    name: string,
): { model: ActorModel; radius: number; speed: number } {
    const actors = content.actors as Record<string, ActorDef>;
    // Players are actors whose model depends on their body, so theirs is looked for below.
    const actor =
        actors[name] ??
        Object.values(actors).find((one) => one.model?.name === name && one.team === 'monsters');
    if (actor?.model) return { model: actor.model, radius: actor.radius, speed: actor.moveSpeed };
    if (!(ACTOR_MODEL_NAMES as string[]).includes(name))
        throw new Error(`Nobody is called ${name}`);
    const height = /^dryad|^witchDeer/.test(name) ? 3.1 : 2;
    return { model: { name, color: 0x888888, height } as ActorModel, radius: 0.5, speed: 7 };
}

/** Plays a script on a body, and returns where everything was. `three` is the one that the game's files use. */
export function record(
    three: typeof Three,
    game: Game,
    who: { name: string; weapon?: WeaponName | undefined },
    { from, to, settles, lasts, act }: Script,
    step: number,
): Recording {
    const { model: source, radius } = findBody(game, who.name);
    const made = game.createActorModel(source, radius, three.TSL.vec3(0));
    const model = { ...made, worn: [], lit: [] };
    if (who.weapon)
        game.dressActor(
            model,
            [{ name: who.weapon, color: 0x808080, slot: 'mainHand' }],
            (color) => new three.MeshStandardNodeMaterial({ color }),
        );
    const { body, anchors } = model;
    const position = { x: 0, y: 0 };
    const velocity = { x: 0, y: 0 };
    let clock = 0;
    const play = (time: number) => {
        const { speed, way, facing, move } = act(time);
        const [wantedX, wantedY] = [Math.cos(way) * speed, Math.sin(way) * speed];
        const [x, y] = [wantedX - velocity.x, wantedY - velocity.y];
        const far = Math.hypot(x, y);
        const isFaster = speed >= Math.hypot(velocity.x, velocity.y);
        const most = (isFaster ? QUICK.up : QUICK.down) * step;
        const part = far > most ? most / far : 1;
        velocity.x += x * part;
        velocity.y += y * part;
        position.x += velocity.x * step;
        position.y += velocity.y * step;
        const pose = move && { ...move, lasts };
        game.placeBody(model, position, facing, radius, pose);
        model.sway?.((clock += step), step, 0, pose, 1, { worn: 0, isChanged: false });
        body.updateMatrixWorld(true);
    };
    for (let left = settles; left > 0; left -= step) play(from);

    const read = (one: Three.Object3D): Place => {
        const { elements } = one.matrixWorld;
        return [elements[12] ?? 0, elements[13] ?? 0, elements[14] ?? 0];
    };
    const found = new Map<string, () => Place>();
    const thigh = body.getObjectByName('thigh');
    const chest = body.getObjectByName('chest');
    const head = model.headParts?.all ?? anchors?.head;
    if (thigh?.parent) found.set('hips', read.bind(undefined, thigh.parent));
    if (chest) found.set('chest', () => toPlace(chest.localToWorld(new three.Vector3(0, 0.45, 0))));
    if (head) found.set('head', read.bind(undefined, head));
    const { mainHand, offHand } = anchors ?? {};
    if (offHand) found.set('left hand', read.bind(undefined, offHand));
    if (mainHand) found.set('right hand', read.bind(undefined, mainHand));
    const tip = who.weapon && mainHand && findTip(three, mainHand);
    if (tip && mainHand) found.set('weapon', () => toPlace(mainHand.localToWorld(tip.clone())));

    const feet = createFeetWatch(three, body, [mainHand, offHand]);
    const recording: Recording = {
        ...{ step, from, body: [], parts: new Map(), feet: new Map() },
    };
    const frames = Math.round((to - from) / step);
    for (let frame = 0; frame <= frames; frame++) {
        play(from + frame * step);
        recording.body.push([position.x, 0, position.y]);
        for (const [name, where] of found)
            recording.parts.set(name, [...(recording.parts.get(name) ?? []), where()]);
        feet.watch(frame);
    }
    recording.feet = feet.finish(frames + 1);
    return recording;
}

const toPlace = ({ x, y, z }: Three.Vector3): Place => [x, y, z];

/** The spot of a weapon that is furthest from the hand, as seen from that. */
function findTip(three: typeof Three, hand: Three.Object3D): Three.Vector3 {
    const toHand = hand.matrixWorld.clone().invert();
    const [at, tip] = [new three.Vector3(), new three.Vector3()];
    hand.traverseVisible((one) => {
        const position = (one as Three.Mesh).geometry?.getAttribute('position');
        for (let index = 0; index < (position?.count ?? 0); index++) {
            at.fromBufferAttribute(position, index).applyMatrix4(one.matrixWorld);
            at.applyMatrix4(toHand);
            if (at.lengthSq() > tip.lengthSq()) tip.copy(at);
        }
    });
    return tip;
}

/** Whether one is somewhere above the other in the body, such as a thigh above a shin. */
function hasAbove(one: Three.Object3D, above: Three.Object3D): boolean {
    for (let at = one.parent; at; at = at.parent) if (at === above) return true;
    return false;
}

/** Which bone moves a corner the most, if that may be a foot, for shapes that have bones. */
function createBoneFinder(mesh: Three.Mesh) {
    const { skeleton } = mesh as Partial<Three.SkinnedMesh>;
    const [which, share] = ['skinIndex', 'skinWeight'].map((name) =>
        mesh.geometry.getAttribute(name),
    );
    if (!skeleton || !which || !share) return undefined;
    return (corner: number) => {
        const shares = [0, 1, 2, 3].map((index) => share.getComponent(corner, index));
        const bone =
            skeleton.bones[which.getComponent(corner, shares.indexOf(Math.max(...shares)))];
        return bone && !NO_FEET.includes(bone.name) ? bone : undefined;
    };
}

/**
 * Finds whatever comes close to the ground, and follows its lowest corner. Bodies have their feet in different ways, so a
 * foot is a group with that name if there are any, and otherwise every shape that gets that low. Of a shape with bones it
 * is whatever one of them moves, and of several along one leg the one that gets the lowest.
 */
function createFeetWatch(
    three: typeof Three,
    body: Three.Object3D,
    others: readonly (Three.Object3D | undefined)[],
) {
    /** `getFoot` says what a corner belongs to, if that may be a foot. */
    const shapes: {
        mesh: Three.Mesh;
        getFoot: (corner: number) => Three.Object3D | undefined;
        every: number;
    }[] = [];
    const isNamed = body.getObjectByName('foot') !== undefined;
    const add = (one: Three.Object3D, foot: Three.Object3D | undefined) => {
        if (!one.visible || others.includes(one)) return;
        const isFoot = one.name === 'foot';
        const own = isFoot ? one : foot;
        // Toes belong to their foot, and to nothing else.
        if (NO_FEET.includes(one.name) && !own) return;
        const mesh = one as Three.Mesh;
        const count = mesh.isMesh ? (mesh.geometry.getAttribute('position')?.count ?? 0) : 0;
        if (count > 0 && (own || !isNamed)) {
            const getBone = own ? undefined : createBoneFinder(mesh);
            const getFoot = getBone ?? (() => own ?? one);
            shapes.push({ mesh, getFoot, every: Math.ceil(count / MOST_CORNERS) });
        }
        for (const child of one.children) add(child, own);
    };
    add(body, undefined);
    const treads = new Map<Three.Object3D, Map<number, Tread>>();
    const getLowest = (one: Map<number, Tread>) =>
        Math.min(...[...one.values()].map(({ low }) => low));
    let before = new Map<string, Place>();
    const at = new three.Vector3();
    return {
        watch(frame: number) {
            const now = new Map<string, Place>();
            const lowest = new Map<Three.Object3D, { key: string; at: Place }>();
            for (const [which, { mesh, getFoot, every }] of shapes.entries()) {
                const position = mesh.geometry.getAttribute('position');
                for (let index = 0; index < position.count; index += every) {
                    mesh.getVertexPosition(index, at).applyMatrix4(mesh.matrixWorld);
                    if (!(at.y < NEAR_GROUND * 3)) continue;
                    const foot = getFoot(index);
                    if (!foot) continue;
                    const key = `${which}:${index}`;
                    now.set(key, toPlace(at));
                    if (at.y < (lowest.get(foot)?.at[1] ?? Infinity))
                        lowest.set(foot, { key, at: toPlace(at) });
                }
            }
            for (const [foot, { key, at: here }] of lowest) {
                const last = before.get(key);
                const slid = last ? Math.hypot(here[0] - last[0], here[2] - last[2]) : 0;
                const tread = treads.get(foot) ?? new Map<number, Tread>();
                treads.set(foot, tread);
                tread.set(frame, {
                    ...{ low: here[1], before: last?.[1] ?? Infinity, slid },
                });
            }
            before = now;
        },
        /** For each foot that ever got close to the ground, every frame. */
        finish(frames: number): Map<string, Tread[]> {
            const near = [...treads].filter(([, one]) => getLowest(one) < NEAR_GROUND);
            const isAlongALeg = (one: Three.Object3D, other: Three.Object3D) =>
                hasAbove(one, other) || hasAbove(other, one);
            const lowest = near.filter(
                ([foot, own]) =>
                    !near.some(
                        ([other, its]) =>
                            other !== foot &&
                            isAlongALeg(foot, other) &&
                            getLowest(its) < getLowest(own),
                    ),
            );
            return new Map(
                lowest.map(([foot, one], index) => [
                    isNamed && lowest.length === 2
                        ? ['left', 'right'][index]!
                        : `${index + 1} ${foot.name}`.trim(),
                    Array.from(
                        { length: frames },
                        (_, frame) =>
                            one.get(frame) ?? { low: Infinity, before: Infinity, slid: 0 },
                    ),
                ]),
            );
        },
    };
}
