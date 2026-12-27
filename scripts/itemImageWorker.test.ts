// The parts of scripts/itemImageWorker.py that need no model, run in the repo's .venv. Skipped
// without one, as the image tool can't run then either.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getMainCheckout } from './mainCheckout.ts';

const PYTHON = join(getMainCheckout(), '.venv/bin/python');

/**
 * What a Python expression gives, with the worker imported as `worker` and PIL's `Image`, after the
 * lines of `setup`.
 */
function evaluate(expression: string, setup: readonly string[] = []): unknown {
    const script = [
        'import json, sys',
        `sys.path.insert(0, ${JSON.stringify(resolve('scripts'))})`,
        'import itemImageWorker as worker',
        'from PIL import Image',
        ...setup,
        `print(json.dumps(${expression}))`,
    ].join('\n');
    // The last line, after what the worker prints on the way.
    const lines = execFileSync(PYTHON, ['-c', script], { encoding: 'utf8' }).trim().split('\n');
    return JSON.parse(lines[lines.length - 1] ?? '');
}

describe.skipIf(!existsSync(PYTHON))('itemImageWorker', () => {
    it('cuts out what another computer drew, apart from the black ones, and draws the sheet', () => {
        // The background remover is replaced by one that keeps the middle.
        const setup = [
            'import tempfile, types',
            'from pathlib import Path',
            'def remove(image, session):',
            '    cut = Image.new("RGBA", image.size, (0, 0, 0, 0))',
            '    cut.paste(image.crop((10, 10, 30, 20)), (10, 10))',
            '    return cut',
            'sys.modules["rembg"] = types.SimpleNamespace(remove=remove, new_session=lambda name: None)',
            'out = Path(tempfile.mkdtemp())',
            'def job(seed, black):',
            '    Image.new("RGB", (40, 30), (200, 150, 60)).save(out / f"rod-{seed}.png")',
            '    return {"kind": "rod", "name": "Rod", "seed": seed, "black": black, "cells": {"width": 1, "height": 1},',
            '        "raw": f"rod-{seed}.png", "cutout": f"rod-{seed}.webp"}',
            'run = {"style": "inkWash", "on": "pc", "model": "krea-2", "lora": None, "steps": 8,',
            '    "jobs": [job(1, False), job(2, True)]}',
            'worker.cut_out_drawn(out / "run.json", run, out)',
            'jobs = json.loads((out / "run.json").read_text())["jobs"]',
        ];
        expect(
            evaluate(
                `[
                    sorted(path.name for path in out.iterdir()),
                    Image.open(out / "rod-1.webp").size,
                    ["finish" in job for job in jobs],
                ]`,
                setup,
            ),
        ).toEqual([
            ['rod-1.png', 'rod-1.webp', 'rod-2.png', 'run.json', 'sheet.png'],
            [22, 12],
            [true, false],
        ]);
    });

    it('finds black images: nearly all one dark value', () => {
        // A black 8x8 image, 64 pixels, with a few gold ones: 63 black is 98%, and 60 is 94%.
        const dotted = [
            'def dotted(dots):',
            '    image = Image.new("RGB", (8, 8), (0, 0, 0))',
            '    image.paste((200, 180, 90), (0, 0, dots, 1))',
            '    return image',
        ];
        expect(
            evaluate(
                `[
                    worker.is_black(dotted(0)),
                    worker.is_black(Image.new("RGB", (8, 8), (12, 12, 12))),
                    worker.is_black(dotted(1)),
                    worker.is_black(dotted(4)),
                    worker.is_black(Image.new("RGB", (8, 8), (40, 40, 40))),
                    worker.is_black(Image.new("RGB", (8, 8), (240, 240, 240))),
                ]`,
                dotted,
            ),
        ).toEqual([true, true, true, false, false, false]);
    });

    it('reads the swap used from sysctl, in GB', () => {
        const line = (used: string) =>
            `"vm.swapusage: total = 2048.00M  used = ${used}  free = 1000.00M  (encrypted)"`;
        expect(
            evaluate(`[
                worker.read_swap_used(${line('512.00M')}),
                worker.read_swap_used(${line('0.00M')}),
                worker.read_swap_used(${line('1.50G')}),
            ]`),
        ).toEqual([0.5, 0, 1.5]);
    });

    it('draws with the headroom free, waits for it a while, and then stops', () => {
        const memory = '{"floor": 6, "headroom": 2, "wait": 60}';
        expect(
            evaluate(`[
                worker.decide_memory_wait(8.0, ${memory}, 0),
                worker.decide_memory_wait(12.5, ${memory}, 75),
                worker.decide_memory_wait(7.9, ${memory}, 0),
                worker.decide_memory_wait(7.9, ${memory}, 59.5),
                worker.decide_memory_wait(7.9, ${memory}, 60),
            ]`),
        ).toEqual(['draw', 'draw', 'wait', 'wait', 'stop']);
    });

    it('boxes the object, not the haze around it', () => {
        // A 20x10 cut-out, transparent but for a faint haze and a solid 4x2 object at (6, 3).
        const hazy = [
            'cut = Image.new("RGBA", (20, 10), (0, 0, 0, 0))',
            'cut.paste((90, 60, 30, 20), (0, 0, 20, 10))',
            'cut.paste((200, 150, 60, 255), (6, 3, 10, 5))',
        ];
        expect(
            evaluate(
                `[
                    worker.find_object_box(cut),
                    worker.find_object_box(Image.new("RGBA", (4, 4), (90, 60, 30, 20))),
                ]`,
                hazy,
            ),
        ).toEqual([[6, 3, 10, 5], null]);
    });

    it('trims to the object, with the margin of its longer side around it and no other padding', () => {
        // A 100x40 object, with a margin of 5%: 5 on every side.
        const wide = [
            'worker.MARGIN = 0.05',
            'cut = Image.new("RGBA", (300, 300), (0, 0, 0, 0))',
            'cut.paste((200, 150, 60, 255), (50, 120, 150, 160))',
            'trimmed = worker.trim(cut)',
        ];
        expect(
            evaluate(
                `[
                    trimmed.size,
                    worker.find_object_box(trimmed),
                    worker.trim(Image.new("RGBA", (5, 7), (0, 0, 0, 0))).size,
                ]`,
                wide,
            ),
        ).toEqual([
            [110, 50],
            [5, 5, 105, 45],
            [5, 7],
        ]);
    });

    it('measures the brightness of the opaque pixels, each counted by its alpha', () => {
        // Half white and half black is 0.5, whatever the transparent pixel is. Pure red is its weight
        // in luma. Two black pixels at half alpha count as one. With nothing opaque, it is bright.
        expect(
            evaluate(
                `[round(worker.measure_brightness(np.array(pixels, dtype=float)), 4) for pixels in [
                    [[[1, 1, 1, 1], [0, 0, 0, 1], [1, 1, 1, 0]]],
                    [[[1, 0, 0, 1]]],
                    [[[1, 1, 1, 1], [0, 0, 0, 0.5], [0, 0, 0, 0.5]]],
                    [[[1, 1, 1, 0]]],
                ]]`,
                ['import numpy as np'],
            ),
        ).toEqual([0.5, 0.2126, 0.5, 1]);
    });

    it('lifts shadows more than highlights, keeps black and white, and rises everywhere', () => {
        // 0.2 with strength 2: 0.2 * (1 + 2 * 0.8^2) = 0.456, 2.28 times. 0.8: 0.864, 1.08 times.
        expect(
            evaluate(
                `[
                    [round(float(v), 4) for v in worker.lift_values(np.array([0, 0.2, 0.8, 1]), 2)],
                    bool(np.all(np.diff(worker.lift_values(np.linspace(0, 1, 101), 3)) > 0)),
                ]`,
                ['import numpy as np'],
            ),
        ).toEqual([[0, 0.456, 0.864, 1], true]);
    });

    it('lifts each pixel by its brightest channel, keeping hue, saturation and alpha', () => {
        // Brown at 0.2 is multiplied 2.28 times in every channel; black and white stay.
        expect(
            evaluate(
                `[[round(float(c), 4) for c in pixel] for pixel in worker.lift(np.array([
                    [0.2, 0.1, 0.05, 0.5], [0, 0, 0, 1], [1, 1, 1, 1],
                ], dtype=float), 2)]`,
                ['import numpy as np'],
            ),
        ).toEqual([
            [0.456, 0.228, 0.114, 0.5],
            [0, 0, 0, 1],
            [1, 1, 1, 1],
        ]);
    });

    it('lifts a dark picture to the floor, at most so strongly, and leaves a bright one', () => {
        // With a floor of 0.2: grey 0.5 stays, and so does grey 0.198, within a step of 255 of it.
        // Grey 0.1 needs 0.1 * (1 + s * 0.81) = 0.2, so s = 1.235. Grey 0.01 can't reach it.
        const grey = ['import numpy as np', 'worker.LIFT_FLOOR = 0.2', 'worker.LIFT_MOST = 3.0'];
        const [bright, near, dark, black] = evaluate(
            `[worker.find_lift(np.full((2, 2, 4), [v, v, v, 1])) for v in [0.5, 0.198, 0.1, 0.01]]`,
            grey,
        ) as number[];
        expect([bright, near, black]).toEqual([0, 0, 3]);
        expect(dark).toBeCloseTo(1.235, 2);
    });

    it('finishes a cut-out: trimmed, and lifted only when it is dark', () => {
        // A 4x2 object in grey 0.1 and in grey 0.5, with a floor of 0.2 and no margin.
        const finished = evaluate(
            `[
                (lambda image, how: [image.size, image.getpixel((1, 1)), how])(*worker.finish(cut))
                for cut in [solid((26, 26, 26)), solid((128, 128, 128))]
            ]`,
            [
                'worker.LIFT_FLOOR = 0.2',
                'worker.MARGIN = 0',
                'def solid(colour):',
                '    cut = Image.new("RGBA", (20, 10), (0, 0, 0, 0))',
                '    cut.paste((*colour, 255), (6, 3, 10, 5))',
                '    return cut',
            ],
        ) as [[number, number], number[], { brightness: number; lift: number }][];
        const [dark, bright] = finished;
        expect(dark?.[0]).toEqual([4, 2]);
        expect(dark?.[2].brightness).toBe(0.102);
        expect(dark?.[2].lift).toBeGreaterThan(1);
        expect(dark?.[1]).toEqual([51, 51, 51, 255]);
        expect(bright).toEqual([[4, 2], [128, 128, 128, 255], { brightness: 0.502, lift: 0 }]);
    });
});
