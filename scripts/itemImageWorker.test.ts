// The parts of scripts/itemImageWorker.py that need no model, run in the repo's .venv. Skipped
// without one, as the image tool can't run then either.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const PYTHON = resolve('.venv/bin/python');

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
    return JSON.parse(execFileSync(PYTHON, ['-c', script], { encoding: 'utf8' }));
}

describe.skipIf(!existsSync(PYTHON))('itemImageWorker', () => {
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
});
