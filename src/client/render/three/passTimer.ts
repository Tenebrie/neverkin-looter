import * as THREE from 'three/webgpu';
import type { CpuSection, GpuPass } from '../../profiler/profiler.ts';
import { profiler } from '../../profiler/profiler.ts';
import type { Span } from './passSpans.ts';
import { createSpanCosts } from './passSpans.ts';

/** What three.js calls the scenes that it draws, by how their names begin. */
const PASSES: readonly { begins: string; gpu: GpuPass; cpu: CpuSection }[] = [
    { begins: 'Shadow Map', gpu: 'shadows', cpu: 'drawShadows' },
    { begins: 'Bloom', gpu: 'glow', cpu: 'drawGlow' },
    { begins: 'Render Pipeline', gpu: 'picture', cpu: 'drawPicture' },
];
const OTHER = { gpu: 'other', cpu: 'drawPicture' } as const;

/** What of its backend three.js uses for timing, which its types leave out. */
interface TimedBackend {
    trackTimestamp: boolean;
    readonly hasTimestamp: boolean;
    /** Only with WebGPU. */
    readonly device?: GPUDevice;
    readonly timestampQueryPool: Readonly<Record<'render' | 'compute', QueryPool | null>>;
    hasTimestampQuery(uid: string): boolean;
    getTimestamp(uid: string): number;
}

/** `GPUMapMode.READ`, which the types leave out. */
const READ = 1;

/** Where WebGPU writes when each pass began and ended. */
interface QueryPool {
    readonly querySet: GPUQuerySet;
    readonly resolveBuffer: GPUBuffer;
    readonly resultBuffer: GPUBuffer;
    /** Where in it a pass has its two times. */
    readonly queryOffsets: Map<string, number>;
    currentQueryIndex: number;
}

/**
 * Reads when the passes began and ended, and makes room for the next ones. Three.js would do the same, but it only
 * tells how long each took.
 */
async function readSpans(device: GPUDevice, pool: QueryPool): Promise<Map<string, Span>> {
    const { querySet, resolveBuffer, resultBuffer, currentQueryIndex: count } = pool;
    const offsets = [...pool.queryOffsets];
    pool.currentQueryIndex = 0;
    pool.queryOffsets.clear();
    if (count === 0) return new Map();
    const encoder = device.createCommandEncoder();
    encoder.resolveQuerySet(querySet, 0, count, resolveBuffer, 0);
    encoder.copyBufferToBuffer(resolveBuffer, 0, resultBuffer, 0, count * 8);
    device.queue.submit([encoder.finish()]);
    await resultBuffer.mapAsync(READ, 0, count * 8);
    const times = new BigUint64Array(resultBuffer.getMappedRange(0, count * 8));
    // They are in nanoseconds.
    const toMs = (at: number) => Number(times[at] ?? 0n) / 1e6;
    const spans = new Map(
        offsets.map(([uid, at]) => [uid, { begin: toMs(at), end: toMs(at + 1) }]),
    );
    resultBuffer.unmap();
    return spans;
}

/** Tells the profiler what each pass of the picture takes. The renderer needs `trackTimestamp`, and to be ready. */
export function createPassTimer(renderer: THREE.WebGPURenderer, scene: THREE.Scene) {
    const backend = renderer.backend as unknown as TimedBackend;
    const canTime = backend.trackTimestamp && backend.hasTimestamp;
    // Only while someone looks at it.
    backend.trackTimestamp = false;
    /** The passes whose times haven't come yet, by frame. */
    let untold: { uid: string; pass: GpuPass }[][] = [];
    let isAsking = false;

    const inspector = new (class extends THREE.InspectorBase {
        override beginRender(uid: string, drawn: THREE.Scene) {
            if (!profiler.isOn) return;
            const { cpu, gpu } =
                drawn === scene && !drawn.name
                    ? ({ cpu: 'drawScene', gpu: 'scene' } as const)
                    : (PASSES.find(({ begins }) => drawn.name.startsWith(begins)) ?? OTHER);
            profiler.begin(cpu);
            untold.at(-1)?.push({ uid, pass: gpu });
        }
        override finishRender() {
            profiler.end();
        }
        // All that is computed is the glow, see `computedGlow.ts`.
        override beginCompute(uid: string) {
            if (!profiler.isOn) return;
            profiler.begin('drawGlow');
            untold.at(-1)?.push({ uid, pass: 'glow' });
        }
        override finishCompute() {
            profiler.end();
        }
    })();
    renderer.inspector = inspector;

    const getCosts = createSpanCosts();
    /** What the passes of a frame took, or undefined if it isn't known for all of them. */
    const readCosts = async (): Promise<(uids: readonly string[]) => number[] | undefined> => {
        const { device } = backend;
        const { render: pool, compute } = backend.timestampQueryPool;
        if (!device || !pool) {
            // WebGL measures one pass at a time, so three.js knows it all.
            await renderer.resolveTimestampsAsync('render');
            return (uids) =>
                uids.length > 0 && pool && uids.every((uid) => backend.hasTimestampQuery(uid))
                    ? uids.map((uid) => backend.getTimestamp(uid))
                    : undefined;
        }
        const pools = compute ? [pool, compute] : [pool];
        const all = await Promise.all(pools.map((one) => readSpans(device, one)));
        const spans = new Map(all.flatMap((its) => [...its]));
        return (uids) => {
            const its = uids.flatMap((uid) => spans.get(uid) ?? []);
            return its.length > 0 && its.length === uids.length ? getCosts(its) : undefined;
        };
    };

    const collect = async () => {
        isAsking = true;
        const asked = untold;
        untold = [];
        try {
            const getFrameCosts = await readCosts();
            for (const passes of asked) {
                const costs = getFrameCosts(passes.map(({ uid }) => uid));
                if (costs) profiler.addGpuFrame(passes.map(({ pass }, i) => [pass, costs[i] ?? 0]));
            }
        } finally {
            isAsking = false;
        }
    };
    return {
        /** Around everything that draws a frame. */
        time(draw: () => void): void {
            const isTiming = profiler.isOn && canTime;
            backend.trackTimestamp = isTiming;
            if (isTiming) untold.push([]);
            else untold = [];
            profiler.time('drawPicture', draw);
            if (isTiming && !isAsking) void collect();
        },
    };
}
