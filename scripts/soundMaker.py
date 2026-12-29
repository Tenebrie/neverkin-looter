"""Makes sounds from descriptions with MOSS-SoundEffect 2, for `makeSounds.ts`, which says what goes into it.

    ~/.cache/entailorment-ears/moss/venv/bin/python scripts/soundMaker.py < orders.json

The orders are a list of {file, prompt, seconds, seed, steps}. Everything stays on this machine. The model is in
~/.cache/entailorment-ears/moss, with its own packages: `model` is OpenMOSS-Team/MOSS-SoundEffect-v2.0 from Hugging Face, and
`code/MOSS-TTS` its program from GitHub. Both are under Apache 2.0, so what it makes may be used and passed on.
"""

import importlib
import importlib.util
import json
import os
import sys
import time
from pathlib import Path

os.environ.update(TORCHDYNAMO_DISABLE="1", HF_HUB_OFFLINE="1")
HOME = Path.home() / ".cache/entailorment-ears/moss"
PACKAGE = "moss_soundeffect_v2"
# Seconds that it works out at once, of which only the beginning is kept. It takes that long whatever is asked for.
ROOM = 10


def load_package():
    """Its program, without installing it."""
    folder = HOME / "code/MOSS-TTS" / PACKAGE
    spec = importlib.util.spec_from_file_location(
        PACKAGE, folder / "__init__.py", submodule_search_locations=[str(folder)]
    )
    package = importlib.util.module_from_spec(spec)
    sys.modules[PACKAGE] = package
    spec.loader.exec_module(package)
    return package


def fit_to_mac(torch):
    """Apple's graphics know no numbers of 64 bits, so what needs them is worked out on the processor."""

    def on_processor(work):
        return lambda dim, position: work(dim, position.cpu()).to(position.device)

    def in_halves(work):
        def halved(*args, **options):
            made = work(*args, **options)
            if isinstance(made, (tuple, list)):
                return tuple(part.to(torch.complex64) for part in made)
            return made.to(torch.complex64)

        return halved

    for name in ("models.wan_video_dit", "models.wan_audio_dit", "pipelines.wan_audio"):
        part = importlib.import_module(f"{PACKAGE}.diffsynth.{name}")
        part.sinusoidal_embedding_1d = on_processor(part.sinusoidal_embedding_1d)
        for key in [key for key in dir(part) if key.startswith("precompute_freqs_cis")]:
            setattr(part, key, in_halves(getattr(part, key)))


def main():
    orders = json.load(sys.stdin)
    package = load_package()
    import soundfile
    import torch

    fit_to_mac(torch)
    maker = package.MossSoundEffectPipeline.from_pretrained(
        str(HOME / "model"), torch_dtype=torch.bfloat16, device="mps"
    )
    for order in orders:
        began = time.time()
        sound = maker(
            prompt=order["prompt"],
            seconds=order["seconds"],
            seed=order["seed"],
            num_inference_steps=order["steps"],
            max_inference_seconds=ROOM,
            progress_bar_cmd=lambda steps: steps,
        )
        samples = sound[0, 0].float().cpu().numpy()
        # A little below the loudest there can be, as the game takes a peak that is cut off for a mistake.
        samples = samples / max(1e-6, abs(samples).max()) * 0.9
        soundfile.write(order["file"], samples, maker.sample_rate, subtype="PCM_24")
        print(f"{Path(order['file']).stem}: {time.time() - began:.0f} s", flush=True)


main()
