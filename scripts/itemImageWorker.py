"""Generates the images of a run that scripts/itemImages.mjs planned, with the model loaded once.

    .venv/bin/python scripts/itemImageWorker.py logs/images/<run>/run.json [--sheet]

For each job it writes the raw PNG, and a cut-out WebP: the background removed, trimmed to the
object, and fitted with a little margin to the aspect of the item's shape. Then sheet.png, with
every cut-out on the bag's colours, labelled with its item and seed. With --sheet, it only draws
the sheet again from the cut-outs that are there.
"""

import json
import os
import re
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Weights stay in the repo, apart from the user's caches. The Hugging Face token stays where
# `hf auth login` puts it, which HF_HOME would otherwise move into models/.
os.environ.setdefault("HF_HOME", str(ROOT / "models" / "huggingface"))
os.environ.setdefault("HF_TOKEN_PATH", str(Path("~/.cache/huggingface/token").expanduser()))
os.environ.setdefault("U2NET_HOME", str(ROOT / "models" / "rembg"))

from PIL import Image, ImageDraw, ImageFont  # noqa: E402

# What MLX keeps of freed buffers for reuse, in GB, as mflux's own low memory mode does. Without a
# limit it grows with every image.
CACHE_LIMIT = 1
# How often the watchdog looks at MLX's memory, and at the machine's, in seconds.
WATCH_MLX = 0.2
WATCH_MACHINE = 1.0
# The background remover. BRIA RMBG 2.0 keeps thin parts such as wires and straps.
CUTTER = "bria-rmbg"
# Alpha above this counts as the object when trimming, so that faint haze doesn't.
SOLID = 24
# Space around the trimmed object, as a share of its longer side.
MARGIN = 0.06

# The sheet, in the colours of the bag in index.html, over the inventory's background.
CELL = 128
GAP = 24
LABEL = 28
PAGE = (12, 10, 26)
BAG = (26, 24, 44)
GRID = (45, 44, 69)
OUTLINE = (66, 68, 97)
TEXT = (223, 230, 255)


def load_model(run):
    """The model loads its already quantized weights from run["weights"] as they are. Without a path,
    mflux would load the upstream bf16 weights whenever a LoRA is given, to bake it in."""
    lora = run["lora"]
    loras = {"lora_paths": [lora["path"]], "lora_scales": [lora["scale"]]} if lora else {}
    # Baking needs dense weights. Unbaked, the LoRA runs beside the quantized layers.
    weights = {"model_path": run["weights"], "quantize": None, "bake_lora": False, **loras}
    from mflux.models.common.config import ModelConfig

    if run["model"] == "flux2-klein-4b":
        from mflux.models.flux2.variants import Flux2Klein

        model = Flux2Klein(model_config=ModelConfig.flux2_klein_4b(), **weights)

        def generate(job):
            return model.generate_image(
                seed=job["seed"],
                prompt=job["prompt"],
                width=job["width"],
                height=job["height"],
                guidance=1.0,
                num_inference_steps=run["steps"],
                scheduler="flow_match_euler_discrete",
            )

        return generate
    if run["model"] == "krea-2":
        from mflux.models.krea2 import Krea2

        model = Krea2(model_config=ModelConfig.krea2(), **weights)
        free_text_encoder(model, {job["prompt"] for job in run["jobs"]})

        def generate(job):
            # Turbo's own settings: guidance 1 and the er_sde sampler, which None picks.
            return model.generate_image(
                seed=job["seed"],
                prompt=job["prompt"],
                width=job["width"],
                height=job["height"],
                guidance=1.0,
                num_inference_steps=run["steps"],
            )

        return generate
    raise ValueError(f"No way to load the image model {run['model']}")


def free_text_encoder(model, prompts):
    """Encodes every prompt of the run up front, then lets the text encoder go, which takes about
    8 GB off while drawing. Krea 2 keeps what it encoded in `prompt_cache`, under the same key that
    generate_image looks up with guidance 1. As mflux's MemorySaver lets text encoders go."""
    import gc

    import mlx.core as mx

    for prompt in prompts:
        model._encode_prompts(prompt=prompt, negative_prompt=None, guidance=1.0)
    model.text_encoder = None
    gc.collect()
    mx.clear_cache()


def get_free_memory():
    """Free, speculative and inactive pages from vm_stat, in GB, as getFreeMemory in
    scripts/modelGuards.ts counts them."""
    vm_stat = subprocess.run(["vm_stat"], capture_output=True, text=True, check=True).stdout
    page = int(re.search(r"page size of (\d+) bytes", vm_stat).group(1))
    names = ("free", "speculative", "inactive")
    pages = sum(int(re.search(rf"^Pages {name}:\s+(\d+)", vm_stat, re.M).group(1)) for name in names)
    return page * pages / 2**30


def watch_memory(limit, floor):
    """Ends the process when MLX holds more than its limit, or the machine has less than its floor
    free, rather than letting it take the machine down. MLX's own limit doesn't stop allocations."""
    import mlx.core as mx

    def stop(reason):
        print(f"Stopped the run: {reason}.", file=sys.stderr, flush=True)
        os._exit(3)

    def watch():
        last_machine = 0.0
        while True:
            held = (mx.get_active_memory() + mx.get_cache_memory()) / 2**30
            if held > limit:
                stop(f"the image model holds {held:.1f} GB, more than the {limit} GB it may")
            if time.monotonic() - last_machine >= WATCH_MACHINE:
                last_machine = time.monotonic()
                free = get_free_memory()
                if free < floor:
                    stop(f"the machine has {free:.1f} GB of memory free, less than {floor} GB")
            time.sleep(WATCH_MLX)

    threading.Thread(target=watch, daemon=True).start()


def cut_out(image, session, cells):
    """The object alone on transparency, trimmed, with a margin, in the aspect of its cells."""
    from rembg import remove

    cut = remove(image, session=session).convert("RGBA")
    box = cut.getchannel("A").point(lambda alpha: 255 if alpha > SOLID else 0).getbbox()
    if box is None:
        print("    Found no object to cut out, so kept the whole image.")
        box = (0, 0, cut.width, cut.height)
    cut = cut.crop(box)
    margin = round(max(cut.size) * MARGIN)
    width, height = cut.width + 2 * margin, cut.height + 2 * margin
    aspect = cells["width"] / cells["height"]
    if width / height < aspect:
        width = round(height * aspect)
    else:
        height = round(width / aspect)
    fitted = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    fitted.paste(cut, ((width - cut.width) // 2, (height - cut.height) // 2))
    return fitted


def draw_sheet(run, out):
    """Every cut-out on a patch of bag as large as its item, one row per item and one column per seed.
    With one seed, the items go in a single row, so that sheets stack into one row per style."""
    jobs = run["jobs"]
    kinds = list(dict.fromkeys(job["kind"] for job in jobs))
    seeds = max(job["seed"] for job in jobs)
    # Where each job goes, as its row and column.
    places = [(0, kinds.index(j["kind"])) if seeds == 1 else (j["kind"], j["seed"] - 1) for j in jobs]
    rows = list(dict.fromkeys(row for row, _ in places))
    columns = max(column for _, column in places) + 1
    title_font = ImageFont.load_default(size=22)
    font = ImageFont.load_default(size=16)
    lora = f", LoRA {Path(run['lora']['path']).stem} at {run['lora']['scale']}" if run["lora"] else ""
    title = f"{run['style']}: {run['model']}{lora}, {run['steps']} steps"
    # Wide enough for two cells and for every label, so that one-cell items keep theirs readable.
    labels = [f"{job['name']}, seed {job['seed']}" for job in jobs]
    measure = ImageDraw.Draw(Image.new("RGB", (1, 1)))
    column_width = max(
        2 * CELL,
        max(job["cells"]["width"] for job in jobs) * CELL,
        *(round(measure.textlength(label, font=font)) for label in labels),
    )
    heights = {row: max(j["cells"]["height"] for j, (r, _) in zip(jobs, places) if r == row) * CELL for row in rows}
    title_height = 52
    width = max(GAP + columns * (column_width + GAP), 2 * GAP + round(measure.textlength(title, font=title_font)))
    height = title_height + sum(heights[row] + LABEL + GAP for row in rows)
    sheet = Image.new("RGB", (width, height), PAGE)
    draw = ImageDraw.Draw(sheet)
    draw.text((GAP, 16), title, font=title_font, fill=TEXT)

    top = title_height
    for row in rows:
        for job, label, (_, index) in ((j, l, p) for j, l, p in zip(jobs, labels, places) if p[0] == row):
            w, h = job["cells"]["width"] * CELL, job["cells"]["height"] * CELL
            column = GAP + index * (column_width + GAP)
            left = column + (column_width - w) // 2
            draw.rectangle((left, top, left + w - 1, top + h - 1), fill=BAG, outline=OUTLINE)
            for x in range(1, job["cells"]["width"]):
                draw.line((left + x * CELL, top + 1, left + x * CELL, top + h - 2), fill=GRID)
            for y in range(1, job["cells"]["height"]):
                draw.line((left + 1, top + y * CELL, left + w - 2, top + y * CELL), fill=GRID)
            cutout = Image.open(out / job["cutout"]).convert("RGBA")
            cutout.thumbnail((w, h), Image.LANCZOS)
            sheet.paste(cutout, (left + (w - cutout.width) // 2, top + (h - cutout.height) // 2), cutout)
            label_left = column + (column_width - draw.textlength(label, font=font)) / 2
            draw.text((label_left, top + h + 6), label, font=font, fill=TEXT)
        top += heights[row] + LABEL + GAP
    sheet.save(out / "sheet.png")


def main():
    run_file = Path(sys.argv[1])
    run = json.loads(run_file.read_text())
    out = Path(run["out"])
    if "--sheet" in sys.argv[2:]:
        draw_sheet(run, out)
        return

    import mlx.core as mx

    memory = run["memory"]
    # Only makes MLX give up its cache sooner; the watchdog is what stops a run.
    mx.set_memory_limit(memory["limit"] * 2**30)
    mx.set_cache_limit(CACHE_LIMIT * 2**30)
    watch_memory(memory["limit"], memory["floor"])
    parent = os.getppid()
    started = time.perf_counter()
    generate = load_model(run)
    from rembg import new_session

    session = new_session(CUTTER)
    print(f"Loaded {run['model']} and {CUTTER} in {time.perf_counter() - started:.1f} s.", flush=True)

    jobs = run["jobs"]
    for number, job in enumerate(jobs, 1):
        if os.getppid() != parent:
            sys.exit("The run was stopped, so the worker stops too.")
        began = time.perf_counter()
        generated = generate(job)
        generated.image.save(out / job["raw"])
        drawn = time.perf_counter()
        cut_out(generated.image, session, job["cells"]).save(out / job["cutout"], quality=90, method=6)
        print(
            f"[{number}/{len(jobs)}] {job['kind']} seed {job['seed']}, {job['width']}x{job['height']}: "
            f"{drawn - began:.1f} s, cut out in {time.perf_counter() - drawn:.1f} s",
            flush=True,
        )
    # As mflux prints it.
    print(f"Peak MLX memory: {mx.get_peak_memory() / 10**9:.2f} GB")
    draw_sheet(run, out)


if __name__ == "__main__":
    main()
