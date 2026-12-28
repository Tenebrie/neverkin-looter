import * as THREE from 'three/webgpu';
import {
    attribute,
    cameraPosition,
    cameraProjectionMatrix,
    float,
    instanceIndex,
    max,
    mix,
    rotate,
    screenSize,
    select,
    sin,
    uniformArray,
    varying,
    vec3,
    vec4,
    vertexIndex,
} from 'three/tsl';
import type { AgingMark, MarkTimes } from './agingMarks.ts';
import { createAgingMarks } from './agingMarks.ts';
import { ramp } from './colorRamp.ts';
import type { Block, BrokenGround, CrackPoint } from './crackPaths.ts';
import { breakGround, STONES } from './crackPaths.ts';
import type { LayMark } from './floorMarks.ts';
import type { Four } from './instances.ts';
import { createInstances, createPresence, four, rgb } from './instances.ts';
import type { Paving } from './pavingJoints.ts';
import { createCrossingFinder, getSlabShade } from './pavingJoints.ts';
import type { Stage } from './stage.ts';
import { getForce } from './strikeWeights.ts';
import { between, TAU } from './stage.ts';

type Value = THREE.Node<'float'>;
type Vec2 = THREE.Node<'vec2'>;
type Vec4 = THREE.Node<'vec4'>;
type Pair = readonly [x: number, y: number];

/** How many broken places there are, and room for those that are just making room. */
const MOST = 32;
const CAPACITY = 40;
/** How many shapes with four corners there is room for in each. */
export const QUADS = 1150;
const CORNERS = QUADS * 4;
/** How many are worked out in one frame, as each takes a moment. When many break at once, the rest follow in the next. */
const AT_ONCE = 2;
/** Just above the floor, in metres. */
const HEIGHT = 0.02;
/** The parts of its circle and of its weight, and so of how long it lasts, that one has which hardly breaks the floor. */
const FAINT = { reach: 0.5, weight: 0.3 };
/** How wide the worn edge of a crack is: a part of how far that is open, and this much more. */
const EDGE = { part: 0.3, more: 0.011 };
/** How far the sides of a crack and its worn edges lean, as the flat part of their normals. */
const LEANS = { side: 0.8, edge: 0.55 };
/**
 * How much light gets to the top of the sides and the ground of a crack, and into a hairline. Its edges are freshly
 * broken, and paler than what has been walked on.
 */
const LIT = { edge: 1.3, side: 0.62, ground: 0.05, hairline: 0.3 };
/** How far something appears from where it is, for each metre that it is higher. */
const RISE = 0.65;
/** Seconds that stones fly. */
const FLIGHT = 0.42;
/** What comes loose where the ground isn't paved: the planks and plates of a deck. */
const UNPAVED = [0x4d4a50, 0x5b534d] as const;

/** Where everything of one kind that is broken is by now: its age, how open it is, its weight and its heat. */
type States = ReturnType<typeof uniformArray<'vec4'>>;
const getState = (states: States, index: THREE.Node<'uint'>, size: number) =>
    states.element(index.div(size)) as unknown as Vec4;

/** How far it is open this far from the middle, where it opens first and closes last. */
const getOpen = (shown: Value, away: Value): Value => ramp(0, 0.45, shown.mul(1.45).sub(away));

const NONE: Pair = [0, 0];
/** Four numbers from this place on. Thousands of times for each place, so without any lists. */
function fill(array: Float32Array, at: number, x: number, y: number, z: number, w: number): void {
    array[at] = x;
    array[at + 1] = y;
    array[at + 2] = z;
    array[at + 3] = w;
}

/** One corner of what is drawn: where it is, how it moves, and how it is lit. */
interface Corner {
    at: Pair;
    /** From there to the edge of a crack that is all open, and from that to the edge on the other side. */
    lip?: Pair;
    across?: Pair;
    /** At the bottom of a crack, so many metres down. */
    depth?: number;
    lean?: Pair;
    /** How much light gets there. */
    lit: number;
}

/**
 * Floor that is broken: cracks with a dark inside, whose far side one can see, and pieces that no longer lie level. All of
 * it is flat, and darkens or brightens the floor below as much as the light of the place falls on a surface that leans
 * that way. The shapes are worked out once, as something breaks, so that no pixel has to.
 */
function createCracks(stage: Stage, states: States, colors: States) {
    const geometry = new THREE.BufferGeometry();
    const createGroup = (name: string) => {
        const array = new Float32Array(CAPACITY * CORNERS * 4);
        const group = new THREE.BufferAttribute(array, 4);
        geometry.setAttribute(name, group);
        return Object.assign(group, { array });
    };
    // Named after what isn't a word of any shader language.
    const groups = [
        createGroup('crackSpot'),
        createGroup('crackSides'),
        createGroup('crackLight'),
    ] as const;
    const arrays = [groups[0].array, groups[1].array, groups[2].array] as const;
    // Three.js asks for one, though everything is placed by the others.
    geometry.setAttribute('position', groups[0]);
    const order = new Uint32Array(CAPACITY * QUADS * 6);
    for (let quad = 0; quad < CAPACITY * QUADS; quad++)
        order.set(
            [0, 1, 2, 0, 2, 3].map((corner) => quad * 4 + corner),
            quad * 6,
        );
    geometry.setIndex(new THREE.BufferAttribute(order, 1));

    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        // As in `createFloorPaint`: light, and as much of the floor as the opacity says.
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.SrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
    });
    const read = (name: string) => attribute<'vec4'>(name, 'vec4');
    const [spot, sides, light] = [read('crackSpot'), read('crackSides'), read('crackLight')];
    const state = getState(states, vertexIndex, CORNERS);
    const color = getState(colors, vertexIndex, CORNERS);
    const [shown, weight, heat] = [state.y, state.z, state.w];
    const [away, lit, depth] = [sides.w, light.z, sides.z];
    const opened = getOpen(shown, away);
    const [lip, across] = [spot.zw, sides.xy];

    // Never thinner than about a pixel, as it would break into dots, but fainter.
    const ground = vec3(spot.x, HEIGHT, spot.y);
    const toCamera = cameraPosition.sub(ground);
    const pixel = toCamera
        .length()
        .mul(2)
        .div(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y));
    const half = lip.length().mul(opened);
    const isCrack = lip.length().greaterThan(0);
    const wider = select(isCrack, max(pixel.mul(0.55).div(half.max(0.0001)), 1), float(1));
    const wide = opened.mul(wider);
    // What is deeper down appears closer to the camera, until the edge on that side hides it.
    const toOther = across.mul(wide);
    const gap = toOther.length().max(0.0001);
    const aside = toCamera.xz
        .div(toCamera.y)
        .dot(toOther.div(gap))
        .mul(depth)
        .mul(opened)
        .mul(ramp(-0.6, 1, weight));
    const part = aside.div(gap).clamp(0, 1);
    const at = spot.xy.add(lip.mul(wide)).add(toOther.mul(part));
    // Nothing is drawn of what isn't there.
    material.positionNode = select(
        shown.greaterThan(0.001),
        vec3(at.x, HEIGHT, at.y),
        vec3(0, -1000, 0),
    );

    // Where that edge hides the bottom of the side, one sees less far down it.
    const isDown = depth.greaterThan(0);
    const seen = gap.div(aside.max(0.0001)).clamp(0, 1);
    const litThere = select(isDown, mix(float(LIT.side), lit, seen), lit);
    const lean = light.xy.mul(ramp(-0.5, 1, weight));
    const facing = stage.light.facing(lean, spot.xy).mul(litThere);
    const strength = opened.div(wider);
    const factor = varying(mix(float(1), facing, strength));
    const glow = varying(color.xyz.mul(select(isDown, strength.mul(heat), float(0))));
    const there = ramp(0, 0.2, stage.light.toFloorEdge());
    material.colorNode = glow.mul(there);
    material.opacityNode = mix(float(1), factor, there);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -5;
    stage.scene.add(mesh);
    const setPresence = createPresence(mesh);
    /** How many shapes each place has, or had when it was last used. */
    const filled = Array.from({ length: CAPACITY }, () => 0);

    return {
        /** Replaces what is in this place. */
        write(
            slot: number,
            mark: AgingMark,
            { cracks, facets, blocks, stones }: BrokenGround,
        ): void {
            const first = slot * CORNERS;
            const before = filled[slot] ?? 0;
            for (const array of arrays) array.fill(0, first * 4, (first + before * 4) * 4);
            let quad = 0;
            const [spots, sideways, lights] = arrays;
            const add = (corners: readonly [Corner, Corner, Corner, Corner]) => {
                if (quad >= QUADS) return;
                for (let index = 0; index < 4; index++) {
                    const corner = corners[index];
                    if (!corner) continue;
                    const { at, lip = NONE, across = NONE, depth = 0, lean = NONE, lit } = corner;
                    const to = (first + quad * 4 + index) * 4;
                    const far = Math.min(1, Math.hypot(at[0], at[1]) / mark.radius);
                    fill(spots, to, mark.x + at[0], mark.y + at[1], lip[0], lip[1]);
                    fill(sideways, to, across[0], across[1], depth, far);
                    fill(lights, to, lean[0], lean[1], lit, 0);
                }
                quad++;
            };

            for (const { points, depth } of cracks) {
                const lips = points.map((point, index) => findLips(points, index, point));
                for (let index = 1; index < points.length; index++) {
                    const [from, to] = [points[index - 1], points[index]];
                    const [begins, ends] = [lips[index - 1], lips[index]];
                    if (!from || !to || !begins || !ends) continue;
                    const ats = [
                        [from.x, from.y],
                        [to.x, to.y],
                    ] as const;
                    const long = Math.hypot(to.x - from.x, to.y - from.y) || 1;
                    /** To the left of its way, 1 long. */
                    const aside = [(from.y - to.y) / long, (to.x - from.x) / long] as const;
                    /** Between two lines along it, each given for both of its ends. */
                    const addBand = (one: (end: 0 | 1) => Corner, other: (end: 0 | 1) => Corner) =>
                        add([one(0), one(1), other(1), other(0)]);
                    const getLip = (end: 0 | 1, side: 'left' | 'right') => {
                        const both = end === 0 ? begins : ends;
                        const lip = both[side];
                        const other = both[side === 'left' ? 'right' : 'left'];
                        const across: Pair = [other[0] - lip[0], other[1] - lip[1]];
                        return { at: ats[end], lip, across };
                    };
                    if (depth === 0) {
                        const lit = LIT.hairline;
                        addBand(
                            (end) => ({ ...getLip(end, 'left'), lit }),
                            (end) => ({ ...getLip(end, 'right'), lit }),
                        );
                        continue;
                    }
                    const ground = (side: 'left' | 'right', own: Partial<Corner> = {}) => {
                        return (end: 0 | 1): Corner => {
                            // It gets shallower as it gets narrower.
                            const { left, right } = end === 0 ? from : to;
                            const deep = Math.max(0.01, Math.min(depth, (left + right) * 1.9));
                            return { ...getLip(end, side), depth: deep, lit: LIT.ground, ...own };
                        };
                    };
                    addBand(ground('left'), ground('right'));
                    for (const side of ['left', 'right'] as const) {
                        // Into the crack from this side of it.
                        const into = side === 'left' ? -1 : 1;
                        const face = (by: number): Pair => [
                            aside[0] * into * by,
                            aside[1] * into * by,
                        ];
                        const lean = face(LEANS.side);
                        addBand(
                            (end) => ({ ...getLip(end, side), lean, lit: LIT.side }),
                            ground(side, { lean }),
                        );
                        const worn = { lean: face(LEANS.edge), lit: LIT.edge };
                        addBand(
                            (end) => ({ ...getLip(end, side), ...worn }),
                            (end) => {
                                const { at, lip, across } = getLip(end, side);
                                const wide = Math.hypot(...lip) || 1;
                                const { left, right } = end === 0 ? from : to;
                                const more = Math.min(1, (left + right) / 0.04) * EDGE.more;
                                const further = 1 + EDGE.part + more / wide;
                                const outer: Pair = [lip[0] * further, lip[1] * further];
                                return { at, lip: outer, across, ...worn };
                            },
                        );
                    }
                }
            }
            for (const { corners, lean, open } of facets) {
                const [a, b, c] = corners.map(({ x, y, part }): Corner => ({
                    at: [x, y],
                    lean: [lean.x * part, lean.y * part],
                    lit: 1 + (open - 1) * part,
                })) as [Corner, Corner, Corner];
                add([a, b, c, c]);
            }
            for (const block of blocks) addBlock(block, add);
            // The floor is darker right around whatever lies on it.
            for (const { x, y, size, roll } of stones) {
                const middle: Corner = { at: [x, y], lit: 0.35 };
                const getEdge = (index: number): Corner => {
                    const angle = roll * TAU + (index / 6) * TAU;
                    const far = size * 1.75;
                    return { at: [x + Math.cos(angle) * far, y + Math.sin(angle) * far], lit: 1 };
                };
                for (let index = 0; index < 6; index += 2)
                    add([middle, getEdge(index), getEdge(index + 1), getEdge(index + 2)]);
            }
            filled[slot] = quad;
            for (const group of groups) {
                group.addUpdateRange(first * 4, Math.max(before, quad) * 4 * 4);
                group.needsUpdate = true;
            }
        },
        /** Draws this many places. Those of them that aren't there are hidden, but prepare the shader the first time. */
        show(places: number): void {
            setPresence(places > 0);
            geometry.setDrawRange(0, Math.max(1, places) * QUADS * 6);
        },
    };
}

/** The top of a block, and the gaps around it, into which its sides go down. The camera only sees those that face it. */
function addBlock(
    { corners, lean: { x: leanX, y: leanY }, height, share, open }: Block,
    add: (corners: readonly [Corner, Corner, Corner, Corner]) => void,
): void {
    const middle = {
        x: corners.reduce((sum, { x }) => sum + x, 0) / corners.length,
        y: corners.reduce((sum, { y }) => sum + y, 0) / corners.length,
    };
    const lean: Pair = [leanX, leanY];
    const top = corners.map(({ x, y }): Pair => [
        middle.x + (x - middle.x) * share,
        // What is higher appears further from the camera, which always looks from the same side.
        middle.y + (y - middle.y) * share - height * RISE,
    ]);
    const [first, ...others] = top;
    for (let index = 1; index < others.length; index += 2) {
        const [a, b, c] = [others[index - 1], others[index], others[index + 1] ?? others[index]];
        if (first && a && b && c)
            add(
                [{ at: first }, { at: a }, { at: b }, { at: c }].map((corner) => ({
                    ...{ ...corner, lean, lit: open },
                })) as unknown as [Corner, Corner, Corner, Corner],
            );
    }
    corners.forEach((corner, index) => {
        const [next, from, to] = [
            corners[(index + 1) % corners.length],
            top[index],
            top[(index + 1) % corners.length],
        ];
        if (!next || !from || !to) return;
        const [x, y] = [(corner.x + next.x) / 2 - middle.x, (corner.y + next.y) / 2 - middle.y];
        const far = Math.hypot(x, y) || 1;
        const side: Pair = [(x / far) * LEANS.side, (y / far) * LEANS.side];
        const bottom = { lean: side, lit: LIT.ground };
        const edge = { lean: side, lit: LIT.side * open };
        add([
            { at: from, ...edge },
            { at: to, ...edge },
            { at: [next.x, next.y], ...bottom },
            { at: [corner.x, corner.y], ...bottom },
        ]);
    });
}

/** From a point of a crack to its edges on both sides, which also hold where it bends. */
function findLips(points: readonly CrackPoint[], index: number, { left, right }: CrackPoint) {
    const [before, after] = [points[Math.max(0, index - 1)], points[index + 1] ?? points[index]];
    const point = points[index];
    const nothing: Pair = [0, 0];
    if (!before || !after || !point) return { left: nothing, right: nothing };
    const getWay = (from: CrackPoint, to: CrackPoint): Pair => {
        const long = Math.hypot(to.x - from.x, to.y - from.y);
        return long === 0 ? [0, 0] : [(to.x - from.x) / long, (to.y - from.y) / long];
    };
    const [came, goes] = [getWay(before, point), getWay(point, after)];
    const [x, y] = [came[0] + goes[0], came[1] + goes[1]];
    const long = Math.hypot(x, y) || 1;
    // The harder it bends, the further it is to where the edges of both pieces meet, up to a point.
    const isEnd = index === 0 || index === points.length - 1;
    const further = isEnd ? 1 : Math.min(1.5, 2 / long);
    const aside: Pair = [(-y / long) * further, (x / long) * further];
    return {
        left: [aside[0] * left, aside[1] * left] as const,
        right: [-aside[0] * right, -aside[1] * right] as const,
    };
}

/** A block with a corner cut off and none of its sides straight, about 1 in radius. */
function createStoneShape(): THREE.BufferGeometry {
    const shape = new THREE.DodecahedronGeometry(1, 0);
    const spots = shape.getAttribute('position');
    const corner = new THREE.Vector3();
    for (let index = 0; index < spots.count; index++) {
        corner.fromBufferAttribute(spots, index);
        // Broken stone has few sides, so those that are close become one.
        corner.set(
            Math.max(-0.62, Math.min(0.7, corner.x)) * 1.2,
            Math.max(-0.45, Math.min(0.5, corner.y + corner.x * 0.3)),
            Math.max(-0.6, Math.min(0.55, corner.z - corner.x * 0.25)) * 1.1,
        );
        spots.setXYZ(index, corner.x, corner.y, corner.z);
    }
    return shape;
}

/** What came loose. It is thrown up from the middle, stays where it lands, and sinks into the ground in the end. */
function createStones(stage: Stage, states: States) {
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, flatShading: true });
    const [place, tint] = [four('place'), four('tint')];
    const state = getState(states, instanceIndex, STONES);
    const [size, roll] = [place.z, place.w];
    const flown = state.x.div(FLIGHT).clamp(0, 1);
    const flat = flown.oneMinus();
    const over = flown.mul(flat).mul(4).mul(roll.mul(0.6).add(0.35));
    const middle = states.element(instanceIndex.div(STONES).add(CAPACITY)) as unknown as Vec4;
    const at: Vec2 = mix(middle.xy, place.xy, flat.mul(flat).oneMinus());
    const shape = attribute<'vec3'>('position', 'vec3').mul(
        vec3(roll.mul(0.5).add(0.75), sin(roll.mul(40)).mul(0.25).add(0.85), 1),
    );
    const turn = vec3(roll.mul(31), roll.mul(57), roll.mul(83)).add(vec3(5, 3, 7).mul(flat));
    const isThere = state.y.greaterThan(0.001).and(size.greaterThan(0));
    // As it goes, the ground closes over it.
    const sunk = ramp(1, 0, state.y).mul(size).mul(1.1);
    material.positionNode = select(
        isThere,
        rotate(shape, turn)
            .mul(size)
            .add(vec3(at.x, over.add(size.mul(0.32)).sub(sunk), at.y)),
        vec3(0, -1000, 0),
    );
    material.colorNode = tint.xyz;
    material.emissiveNode = tint.xyz.mul(stage.light.onSurface());
    const instances = createInstances(
        stage.scene,
        createStoneShape(),
        material,
        ['place', 'tint'],
        CAPACITY * STONES,
    );
    instances.mesh.receiveShadow = true;
    const nothing: Four = [0, 0, 0, 0];

    return {
        write(slot: number, mark: AgingMark, { stones }: BrokenGround, paving?: Paving): void {
            const [one, other] = (paving?.colors ?? UNPAVED).map((color) => rgb(color));
            for (let index = 0; index < STONES; index++) {
                const stone = stones[index];
                if (!stone || !one || !other) {
                    instances.write(slot * STONES + index, [nothing, nothing]);
                    continue;
                }
                const at = { x: mark.x + stone.x, y: mark.y + stone.y };
                const shade = paving ? getSlabShade(paving, at) : stone.roll;
                const bright = between(0.75, 1.05);
                const mixed = (part: 0 | 1 | 2) =>
                    (one[part] + (other[part] - one[part]) * shade) * bright;
                instances.write(slot * STONES + index, [
                    [at.x, at.y, stone.size, stone.roll],
                    [mixed(0), mixed(1), mixed(2), 0],
                ]);
            }
            instances.upload(slot * STONES, STONES);
        },
        show: (places: number): void => instances.show(places * STONES),
    };
}

/** Breaks the floor where something heavy hits it. It stays broken for a while, and closes again from its ends inwards. */
export function createBrokenFloor(stage: Stage, times: MarkTimes): LayMark {
    const createStates = (count: number) => {
        const values = Array.from({ length: count }, () => new THREE.Vector4());
        return { values, nodes: uniformArray<'vec4'>(values, 'vec4') };
    };
    // The second half says where the middles are.
    const states = createStates(CAPACITY * 2);
    const colors = createStates(CAPACITY);
    const cracks = createCracks(stage, states.nodes, colors.nodes);
    const stones = createStones(stage, states.nodes);
    const marks = createAgingMarks({ ...times, most: MOST, capacity: CAPACITY });
    /** Which of the places each one has. */
    const slots: (AgingMark | undefined)[] = Array.from({ length: CAPACITY }, () => undefined);
    let last = 0;

    const build = (mark: AgingMark): number => {
        const slot = slots.indexOf(undefined);
        if (slot === -1) return slot;
        slots[slot] = mark;
        const paving = stage.getPaving();
        const findCrossing = paving && createCrossingFinder(paving);
        const { x, y } = mark;
        const broken = breakGround(
            mark.radius,
            mark.seed,
            getForce(mark.strength),
            findCrossing &&
                ((from, to) => {
                    const found = findCrossing(
                        { x: x + from.x, y: y + from.y },
                        { x: x + to.x, y: y + to.y },
                    );
                    return found && { ...found, at: { x: found.at.x - x, y: found.at.y - y } };
                }),
        );
        cracks.write(slot, mark, broken);
        stones.write(slot, mark, broken, paving);
        states.values[CAPACITY + slot]?.set(x, y, 0, 0);
        const [hot, main] = [rgb(mark.theme.hot, 0.08), rgb(mark.theme.main, 0.32)];
        colors.values[slot]?.set(main[0] + hot[0], main[1] + hot[1], main[2] + hot[2], 0);
        return slot;
    };

    stage.layer({
        flush() {
            const { clock } = stage;
            const kept = marks.advance(clock - last);
            last = clock;
            for (const [slot, mark] of slots.entries())
                if (mark && !kept.includes(mark)) {
                    slots[slot] = undefined;
                    states.values[slot]?.set(0, 0, 0, 0);
                }
            let built = 0;
            for (const mark of kept) {
                const known = slots.indexOf(mark);
                if (known === -1 && built++ >= AT_ONCE) continue;
                const slot = known === -1 ? build(mark) : known;
                states.values[slot]?.set(mark.age, mark.shown, mark.weight, mark.heat);
            }
            const used = slots.findLastIndex((mark) => mark !== undefined) + 1;
            cracks.show(used);
            stones.show(used);
        },
    });
    return (mark) => {
        const force = getForce(mark.strength);
        const grow = (share: number) => share + (1 - share) * force;
        marks.lay({
            ...mark,
            radius: mark.radius * grow(FAINT.reach),
            weight: mark.weight * grow(FAINT.weight),
        });
    };
}
