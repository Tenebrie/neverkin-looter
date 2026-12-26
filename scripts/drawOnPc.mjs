// Draws a planned run on the user's other computer, for `npm run concepts -- --pc`. There, stable-diffusion.cpp
// has the same model and LoRA as here, in a folder of ours, see `scripts/remoteRun.mjs`. Its seeds
// give other pictures than here. A picture of 1280x720 takes about 36 s and 10 GB of its graphics memory.
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { getMainCheckout } from './mainCheckout.ts';
import { isProcessAlive, takeModelLock } from './modelGuards.ts';

const CONFIG = join(homedir(), '.ssh/entailorment_pc.conf');
/** In our folder there. Commands run two folders deeper, in the copy of this checkout. */
const DRAWN = 'drawing/out/concepts';
/** MB of graphics memory that must be free before each picture, as the user works there too. */
const FREE_MEMORY = 10_500;
const SHORT_OF_MEMORY = 4;
/** Bytes that a PNG has at least for each pixel, unless it is all black, as broken pictures are. */
const LEAST_DETAIL = 0.1;

// Run as `bash -c <this> draw <picture> <arguments of sd-cli>`. Says the most graphics memory in use.
const DRAW = `
cd ../../drawing && mkdir -p out/concepts
card=$(dirname "$(grep -H . /sys/class/drm/card*/device/mem_info_vram_total | sort -t: -k2 -n | tail -1 | cut -d: -f1)")
used() { echo $(( $(cat "$card/mem_info_vram_used") / 1048576 )); }
free=$(( $(cat "$card/mem_info_vram_total") / 1048576 - $(used) ))
if [ $free -lt ${FREE_MEMORY} ]; then echo "Only $free MB of graphics memory free."; exit ${SHORT_OF_MEMORY}; fi
picture=$1; shift
(peak=0; trap 'echo "    Most graphics memory in use: $peak MB"; exit' TERM
while true; do now=$(used); [ $now -gt $peak ] && peak=$now; sleep 0.5; done) & watch=$!
program/sd-cli --diffusion-model models/krea2TurboQ6.gguf --llm models/qwen3vl4b.safetensors \\
    --vae models/qwenImageVae.safetensors --lora-model-dir models/loras --cfg-scale 1.0 \\
    --offload-to-cpu --diffusion-fa --vae-tiling "$@" -o "out/concepts/$picture" > out/concepts/log.txt 2>&1
code=$?
kill $watch; wait $watch
[ $code = 0 ] || tail -20 out/concepts/log.txt
exit $code`;

/**
 * Draws the jobs into the folder `out`, one at a time, each copied back as it is done. Stops at the first
 * that fails, such as for lack of graphics memory. A black picture is drawn again as the next of its
 * spares, as here. Returns whether everything was drawn.
 */
export function drawOnPc({ style, steps, size, out, jobs, spares }) {
    let releaseLock;
    try {
        const lock = join(getMainCheckout(), 'models/pcModelRun.lock');
        releaseLock = takeModelLock(lock, process.pid, isProcessAlive);
    } catch (error) {
        console.error(error.message);
        process.exit(2);
    }
    process.on('exit', releaseLock);
    mkdirSync(out, { recursive: true });
    const drawn = [];
    const saveRun = () => {
        const run = { style: 'scenes', on: 'pc', lora: style.lora, steps, size, jobs: drawn };
        writeFileSync(join(out, 'run.json'), `${JSON.stringify(run, null, 4)}\n`);
    };
    const queue = [...jobs];

    const lora = style.lora
        ? ` <lora:${style.lora.file.replace('.safetensors', '')}:${style.lora.scale}>`
        : '';
    while (queue.length > 0) {
        const { kind, prompt, raw, seed, width, height } = queue[0];
        const started = performance.now();
        const options = ['--steps', steps, '-W', width, '-H', height, '-s', seed].map(String);
        const command = ['bash', '-c', DRAW, 'draw', raw, ...options, '-p', `${prompt}${lora}`];
        const script = join(import.meta.dirname, 'remoteRun.mjs');
        const from = `entailorment-pc:entailorment-agent/${DRAWN}/${raw}`;
        const succeeds = (program, args) =>
            spawnSync(program, args, { stdio: 'inherit' }).status === 0;
        if (
            !succeeds(process.execPath, [script, ...command]) ||
            !succeeds('rsync', ['-e', `ssh -F ${CONFIG}`, from, `${out}/`])
        ) {
            const left = queue.map((job) => job.raw).join(', ');
            console.error(`Stopped on the other computer. Left undrawn: ${left}`);
            return false;
        }
        const seconds = Math.round((performance.now() - started) / 1000);
        const black = statSync(join(out, raw)).size < width * height * LEAST_DETAIL;
        drawn.push({ ...queue.shift(), seconds, black });
        saveRun();
        console.log(
            `${raw}: ${seconds} s${black ? ', came out black' : ''}. ${queue.length} left.`,
        );
        const spare = black ? spares.findIndex((job) => job.kind === kind) : -1;
        if (spare >= 0) queue.unshift(...spares.splice(spare, 1));
    }
    return true;
}
