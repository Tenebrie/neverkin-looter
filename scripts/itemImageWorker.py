"""Generates the images of a run that scripts/itemImages.mjs or scripts/sceneImages.mjs planned, with
the model loaded once. Only scripts/runImageModel.mjs starts it to draw, as that holds the lock.

    .venv/bin/python scripts/itemImageWorker.py logs/images/<run>/run.json [--sheet | --cut-out | --refinish]

For each job it writes the raw PNG, and a cut-out WebP: the background removed, trimmed to the
object with a little margin, and lifted when it is dark. Then sheet.png, with every cut-out on the
bag's colours, labelled with its item and seed. With --sheet, it only draws the sheet again from
the cut-outs that are there. With --cut-out, it cuts out the raw PNGs that are there, as drawn on
another computer, and draws the sheet.

A job without a `cutout`, as scenes are, only gets its raw PNG, and a run of them has no sheet.

With --refinish, it loads no model: each job names a cut-out made before as its `source`, which it
trims and lifts as new cut-outs are, into the job's `cutout`. Then sheet-before.png of the pictures
in before/, and sheet.png of the finished ones, wrapped into rows.

An image that comes out black, as the model's NaN pixels do, gets no cut-out: the item is drawn
again with the next of its spare jobs, which have the seeds after those planned. After each image,
run.json lists the jobs drawn so far, each with whether it came out black and the free memory and
swap before and after it. Before each image, it waits a while for memory, and otherwise ends the
run early with exit code 4, keeping what it drew.
"""

import json
import os
import re
import subprocess
import sys
import threading
import time
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Weights stay in the repo, apart from the user's caches. The Hugging Face token stays where
# `hf auth login` puts it, which HF_HOME would otherwise move into models/.
os.environ.setdefault("HF_HOME", str(ROOT / "models" / "huggingface"))
os.environ.setdefault("HF_TOKEN_PATH", str(Path("~/.cache/huggingface/token").expanduser()))
os.environ.setdefault("U2NET_HOME", str(ROOT / "models" / "rembg"))

import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

# What MLX keeps of freed buffers for reuse, in GB, as mflux's own low memory mode does. Without a
# limit it grows with every image.
CACHE_LIMIT = 1
# How often the watchdog looks at MLX's memory, and at the machine's, in seconds.
WATCH_MLX = 0.2
WATCH_MACHINE = 1.0
# The background remover. BRIA RMBG 2.0 keeps thin parts such as wires and straps.
CUTTER = "bria-rmbg"
# Alpha above this counts as the object when trimming, so that faint haze doesn't. The kept
# pictures have no haze or shadow that widens the box: at 64 or 128 their boxes are a pixel smaller.
SOLID = 24
# Space around the trimmed object, as a share of its longer side. The game fits a picture into its
# cells or slot as it is, so this only keeps the soft edge off the cells' edges.
MARGIN = 0.03
# A picture whose opaque pixels are darker than this on average, as the luma of their sRGB values
# from 0 to 1, is lifted until they are not. The Gala and Bartender pieces were 0.06 to 0.09, and
# most others 0.18 to 0.35. Within one step of 255 counts as there, so that finishing a finished
# picture changes nothing.
LIFT_FLOOR = 0.15
# The most a picture is lifted, as the strength of the curve in lift_values. Above 3 the curve would
# turn some values down.
LIFT_MOST = 3.0
# Rec. 709 weights of red, green and blue in luma.
LUMA = (0.2126, 0.7152, 0.0722)
# Pictures in a row of a sheet that wraps, as the refinished ones do.
WRAP = 10
# An image is black when at least this share of its pixels has one brightness, that dark or darker.
# The NaN pixels of a broken image turn to 0 when cast.
BLACK_SHARE = 0.95
BLACK_VALUE = 16
# How often a run that waits for memory looks again, in seconds.
WATCH_WAIT = 2.0
# The exit code of a run that ended early for memory, as scripts/runImageModel.mjs reads it.
STOPPED_FOR_MEMORY = 4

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
    """The memory that macOS can give without swapping, in GB: free, speculative and inactive pages from
    vm_stat. Inactive pages hold files read earlier, and are given up first."""
    vm_stat = subprocess.run(["vm_stat"], capture_output=True, text=True, check=True).stdout
    page = int(re.search(r"page size of (\d+) bytes", vm_stat).group(1))
    names = ("free", "speculative", "inactive")
    pages = sum(int(re.search(rf"^Pages {name}:\s+(\d+)", vm_stat, re.M).group(1)) for name in names)
    return page * pages / 2**30


def read_swap_used(sysctl):
    """GB of swap used, from what `sysctl vm.swapusage` prints, such as
    "vm.swapusage: total = 2048.00M  used = 5.25M  free = 2042.75M  (encrypted)"."""
    amount, unit = re.search(r"used = ([\d.]+)([KMG])", sysctl).groups()
    return float(amount) * {"K": 2**-20, "M": 2**-10, "G": 1}[unit]


def read_memory():
    """Free memory and swap used, in GB, as run.json keeps them for each image."""
    sysctl = subprocess.run(["sysctl", "vm.swapusage"], capture_output=True, text=True, check=True).stdout
    return {"free": round(get_free_memory(), 2), "swap": round(read_swap_used(sysctl), 2)}


def decide_memory_wait(free, memory, waited):
    """Before the next image: "draw" when the machine has the headroom free above the floor, "wait"
    for it until the run has waited its while, in seconds, and then "stop"."""
    if free >= memory["floor"] + memory["headroom"]:
        return "draw"
    return "wait" if waited < memory["wait"] else "stop"


def wait_for_memory(memory):
    """Waits until the next image may be drawn, and says whether it may."""
    started = time.monotonic()
    waiting = False
    while True:
        free = get_free_memory()
        decision = decide_memory_wait(free, memory, time.monotonic() - started)
        needed = memory["floor"] + memory["headroom"]
        if decision == "draw":
            if waiting:
                print(f"    {free:.1f} GB free again after {time.monotonic() - started:.0f} s.", flush=True)
            return True
        if decision == "stop":
            print(
                f"Ended the run early: the machine had {free:.1f} GB of memory free after {memory['wait']} s, "
                f"less than the {needed} GB that the next image waits for. Kept what was drawn.",
                file=sys.stderr,
                flush=True,
            )
            return False
        if not waiting:
            print(f"    Waiting for memory: {free:.1f} GB free, and the next image waits for {needed} GB.", flush=True)
            waiting = True
        time.sleep(WATCH_WAIT)


def is_black(image):
    """Whether an image is nearly all one dark value, as the model returns when its pixels are NaN."""
    histogram = image.convert("L").histogram()
    value = max(range(len(histogram)), key=histogram.__getitem__)
    return value <= BLACK_VALUE and histogram[value] >= BLACK_SHARE * sum(histogram)


def generate_watched(generate, job):
    """Draws a job, and says whether the model warned of invalid values while casting, as it does when
    its pixels are NaN. Other warnings are shown as usual."""
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        generated = generate(job)
    nan = False
    for warning in caught:
        if issubclass(warning.category, RuntimeWarning) and "invalid value" in str(warning.message):
            nan = True
        else:
            warnings.warn_explicit(warning.message, warning.category, warning.filename, warning.lineno)
    return generated, nan


def save_run(run_file, run, drawn, spares):
    """Writes run.json with the jobs drawn so far, in place, so that a stopped run keeps them too."""
    temporary = run_file.with_suffix(".json.part")
    temporary.write_text(json.dumps({**run, "jobs": drawn, "spares": spares}, indent=4) + "\n")
    temporary.replace(run_file)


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


def find_object_box(cut):
    """The box of the object in a cut-out, as its pixels with alpha above SOLID, or None if none."""
    return cut.getchannel("A").point(lambda alpha: 255 if alpha > SOLID else 0).getbbox()


def trim(cut):
    """The object alone, with MARGIN of transparency around it, or the whole cut-out if it has none."""
    box = find_object_box(cut)
    if box is None:
        print("    Found no object to cut out, so kept the whole image.")
        return cut
    cut = cut.crop(box)
    margin = round(max(cut.size) * MARGIN)
    framed = Image.new("RGBA", (cut.width + 2 * margin, cut.height + 2 * margin), (0, 0, 0, 0))
    framed.paste(cut, (margin, margin))
    return framed


def measure_brightness(pixels):
    """How bright the opaque pixels of an RGBA array of 0 to 1 are on average, as the luma of their
    sRGB values, each counted by its alpha. 1 when it has none, so that it isn't lifted."""
    alpha = pixels[..., 3]
    if alpha.sum() == 0:
        return 1.0
    return float((pixels[..., :3] @ LUMA * alpha).sum() / alpha.sum())


def lift_values(values, strength):
    """The curve that lifts a picture: each value v from 0 to 1 times 1 + strength * (1 - v)^2. Black
    stays black and white stays white, and the darker a value, the more it is multiplied, up to
    1 + strength. It rises everywhere while the strength is at most 3."""
    return values * (1 + strength * (1 - values) ** 2)


def lift(pixels, strength):
    """An RGBA array of 0 to 1 lifted: the brightest channel of each pixel follows the curve and the
    others keep their share of it, so that hue and saturation stay as they were. Alpha stays too."""
    value = pixels[..., :3].max(axis=-1)
    scale = np.where(value > 0, lift_values(value, strength) / np.maximum(value, 1e-9), 1.0)
    lifted = pixels.copy()
    lifted[..., :3] *= scale[..., None]
    return lifted


def find_lift(pixels):
    """How strongly to lift an RGBA array of 0 to 1: 0 when it is bright enough, else the strength
    that brings its brightness to LIFT_FLOOR, at most LIFT_MOST."""
    if measure_brightness(pixels) >= LIFT_FLOOR - 1 / 255:
        return 0.0
    if measure_brightness(lift(pixels, LIFT_MOST)) < LIFT_FLOOR:
        return LIFT_MOST
    low, high = 0.0, LIFT_MOST
    while high - low > 0.005:
        middle = (low + high) / 2
        if measure_brightness(lift(pixels, middle)) < LIFT_FLOOR:
            low = middle
        else:
            high = middle
    return high


def finish(cut):
    """A cut-out trimmed and, when dark, lifted. Also how: its brightness before, and the strength
    it was lifted with, 0 if it wasn't."""
    trimmed = trim(cut.convert("RGBA"))
    pixels = np.asarray(trimmed, dtype=np.float64) / 255
    strength = find_lift(pixels)
    finished = trimmed
    if strength > 0:
        lifted = np.rint(np.clip(lift(pixels, strength), 0, 1) * 255).astype(np.uint8)
        finished = Image.fromarray(lifted, "RGBA")
    return finished, {"brightness": round(measure_brightness(pixels), 3), "lift": round(strength, 2)}


def cut_out(image, session):
    """The object alone on transparency, finished: trimmed, and lifted when it is dark."""
    from rembg import remove

    return finish(remove(image, session=session))


def save_cutout(image, job, out, session):
    """Cuts out what was drawn of a job into its `cutout`, and notes in the job how it was finished."""
    cutout, job["finish"] = cut_out(image, session)
    cutout.save(out / job["cutout"], quality=90, method=6)


def cut_out_drawn(run_file, run, out):
    """Cuts out every picture of a run that was drawn elsewhere, apart from the black ones."""
    from rembg import new_session

    session = new_session(CUTTER)
    for job in run["jobs"]:
        if job["black"]:
            continue
        save_cutout(Image.open(out / job["raw"]).convert("RGB"), job, out, session)
        print(f"{job['raw']}: cut out{', ' + how if (how := describe_finish(job['finish'])) else ''}", flush=True)
    save_run(run_file, run, run["jobs"], [])
    draw_sheet(run, out)


def describe_finish(finish):
    """How a cut-out was finished, for the log and the sheet, or nothing if it was only trimmed."""
    if not finish or not finish["lift"]:
        return ""
    return f"lifted {finish['lift']:.2f} from {finish['brightness']:.2f}"


def refinish(run_file, run, out):
    """Finishes each job's `source` again into its `cutout`, and draws the sheets before and after."""
    for job in run["jobs"]:
        finished, how = finish(Image.open(job["source"]))
        finished.save(out / job["cutout"], quality=90, method=6)
        job["finish"] = how
        print(f"{job['kind']}: {describe_finish(how) or 'trimmed'}", flush=True)
    save_run(run_file, run, run["jobs"], [])
    before = [{**job, "finish": None} for job in run["jobs"]]
    draw_sheet({**run, "jobs": before}, out / "before", "before refinishing", WRAP, out / "sheet-before.png")
    draw_sheet(run, out, "refinished: trimmed, and lifted when dark", WRAP)


def draw_sheet(run, out, title=None, wrap=None, to=None):
    """Every cut-out in `out` on a patch of bag as large as its item, one row per item with its
    pictures side by side, and none of the black ones. With one picture an item, the items go in a
    single row, so that sheets stack into one row per style, or in rows of `wrap`. Into `to`, or
    else sheet.png in `out`, titled with the run's model unless given a title."""
    jobs = [job for job in run["jobs"] if not job.get("black") and "cutout" in job]
    if not jobs:
        print("No picture came out, so there is no sheet.")
        return
    kinds = list(dict.fromkeys(job["kind"] for job in jobs))
    pictures = {kind: [job for job in jobs if job["kind"] == kind] for kind in kinds}
    single = all(len(of_kind) == 1 for of_kind in pictures.values())
    # Where each job goes, as its row and column.
    places = [(0, kinds.index(j["kind"])) if single else (j["kind"], pictures[j["kind"]].index(j)) for j in jobs]
    if single and wrap:
        places = [divmod(column, wrap) for _, column in places]
    rows = list(dict.fromkeys(row for row, _ in places))
    columns = max(column for _, column in places) + 1
    title_font = ImageFont.load_default(size=22)
    font = ImageFont.load_default(size=16)
    if title is None:
        lora = f", LoRA {Path(run['lora']['path']).stem} at {run['lora']['scale']}" if run["lora"] else ""
        title = f"{run['style']}: {run['model']}{lora}, {run['steps']} steps{', on the PC' if run.get('on') == 'pc' else ''}"
    # Wide enough for two cells and for every label, so that one-cell items keep theirs readable.
    labels = [", ".join(filter(None, (job["name"], f"seed {job['seed']}", describe_finish(job.get("finish"))))) for job in jobs]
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
    sheet.save(to or out / "sheet.png")


def main():
    run_file = Path(sys.argv[1])
    run = json.loads(run_file.read_text())
    out = Path(run["out"])
    if "--sheet" in sys.argv[2:]:
        draw_sheet(run, out)
        return
    if "--cut-out" in sys.argv[2:]:
        cut_out_drawn(run_file, run, out)
        return
    if "--refinish" in sys.argv[2:]:
        refinish(run_file, run, out)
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
    session = None
    if any("cutout" in job for job in run["jobs"]):
        from rembg import new_session

        session = new_session(CUTTER)
    print(f"Loaded {run['model']}{f' and {CUTTER}' if session else ''} in {time.perf_counter() - started:.1f} s.", flush=True)

    queue = list(run["jobs"])
    spares = list(run.get("spares", []))
    drawn = []
    stopped = False
    while queue:
        if os.getppid() != parent:
            sys.exit("The run was stopped, so the worker stops too.")
        if not wait_for_memory(memory):
            stopped = True
            break
        job = queue.pop(0)
        before = read_memory()
        began = time.perf_counter()
        generated, nan = generate_watched(generate, job)
        took = time.perf_counter() - began
        generated.image.save(out / job["raw"])
        black = nan or is_black(generated.image)
        job.update(black=black, nanWarning=nan, memory={"before": before, "after": read_memory()})
        drawn.append(job)
        heading = f"[{len(drawn)}/{len(drawn) + len(queue)}] {job['kind']} seed {job['seed']}, {job['width']}x{job['height']}"
        if black:
            spare = next((spare for spare in spares if spare["kind"] == job["kind"]), None)
            again = "and its redraws are used up"
            if spare:
                spares.remove(spare)
                queue.insert(0, spare)
                again = f"so drawing it again with seed {spare['seed']}"
            cause = "the model warned of invalid values" if nan else "nearly all one dark value"
            print(f"{heading}: {took:.1f} s, came out black ({cause}), {again}", flush=True)
        elif "cutout" not in job:
            print(f"{heading}: {took:.1f} s", flush=True)
        else:
            cutting = time.perf_counter()
            save_cutout(generated.image, job, out, session)
            lifted = describe_finish(job["finish"])
            print(f"{heading}: {took:.1f} s, cut out in {time.perf_counter() - cutting:.1f} s{', ' + lifted if lifted else ''}", flush=True)
        save_run(run_file, run, drawn, spares)
    if stopped:
        left = ", ".join(f"{job['kind']} seed {job['seed']}" for job in queue)
        print(f"Left undrawn: {left}.", file=sys.stderr, flush=True)
        save_run(run_file, run, drawn, spares)
    # As mflux prints it.
    print(f"Peak MLX memory: {mx.get_peak_memory() / 10**9:.2f} GB")
    if session:
        draw_sheet({**run, "jobs": drawn}, out)
    if stopped:
        sys.exit(STOPPED_FOR_MEMORY)


if __name__ == "__main__":
    main()
