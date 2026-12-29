"""How alike sounds are, for finding variations of one that the user likes.

    npm run sounds:alike -- <new.wav> <liked.wav> [more liked ones]
    npm run sounds:alike -- --words "a deep impact, bubbling acid" <file.wav>

With several liked ones, it also says how alike those are, which is what a new one has to reach. It says whether a sound
belongs, never whether it is good. With --words, it says which description fits best, which works for real things such as
swords and fire, and not for magic. See "Borrowed ears" in docs/soundPlan.md for how well, and for what is allowed.

CLAP listens, on this machine only. Nothing is kept. The model is laion/larger_clap_general, in ~/.cache/entailorment-ears/clap.
"""

import os
import sys
import warnings
from math import gcd
from pathlib import Path

MODEL = Path.home() / ".cache/entailorment-ears/clap"
RATE = 48000
# Seconds that are listened to. Whatever comes later is a tail.
MOST = 3


def load(path):
    import numpy as np
    from scipy.io import wavfile
    from scipy.signal import resample_poly

    rate, samples = wavfile.read(path)
    samples = samples.astype(np.float32)
    if samples.ndim > 1:
        samples = samples.mean(axis=1)
    # Files of 24 bits come with far larger numbers than those of 16, and would be heard as noise.
    samples = samples / max(1e-9, np.abs(samples).max()) * 0.7
    shared = gcd(rate, RATE)
    return resample_poly(samples, RATE // shared, rate // shared).astype(np.float32)[: RATE * MOST]


class Ears:
    def __init__(self):
        os.environ["HF_HUB_OFFLINE"] = "1"
        warnings.filterwarnings("ignore")
        from transformers import ClapModel, ClapProcessor

        self.model = ClapModel.from_pretrained(MODEL, local_files_only=True).eval()
        self.processor = ClapProcessor.from_pretrained(MODEL, local_files_only=True)

    def _measure(self, measure, **what):
        import torch

        with torch.no_grad():
            found = measure(**self.processor(return_tensors="pt", **what))
        found = getattr(found, "pooler_output", found)
        return torch.nn.functional.normalize(found, dim=-1).numpy()

    def hear(self, path):
        return self._measure(self.model.get_audio_features, audio=load(path), sampling_rate=RATE)[0]

    def read(self, words):
        texts = [f"This is a sound of {one}" for one in words]
        return self._measure(self.model.get_text_features, text=texts, padding=True)


def compare(ears, new, liked):
    heard = [ears.hear(path) for path in liked]
    candidate = ears.hear(new)
    alike = sum(float(candidate @ one) for one in heard) / len(heard)
    print(f"{Path(new).stem}: {alike:.2f} like the liked ones")
    if len(heard) < 2:
        print("One liked sound alone doesn't say what to reach. Variations of the same recording were mostly above 0.75.")
        return
    among = [
        sum(float(one @ other) for other in heard if other is not one) / (len(heard) - 1)
        for one in heard
    ]
    for path, value in zip(liked, among):
        print(f"  {Path(path).stem}: {value:.2f} like the others")
    print("Belongs to them" if alike >= min(among) else "Less alike than any of them")


def describe(ears, words, path):
    fits = ears.read(words) @ ears.hear(path)
    for value, one in sorted(zip(fits.tolist(), words), reverse=True):
        print(f"{value:.2f}  {one}")


def main(given):
    is_words = given[:1] == ["--words"]
    if len(given) < (3 if is_words else 2):
        sys.exit(__doc__)
    if not MODEL.exists():
        sys.exit(f"The model isn't in {MODEL}")
    ears = Ears()
    if is_words:
        describe(ears, [one.strip() for one in given[1].split(",")], given[2])
    else:
        compare(ears, given[0], given[1:])


if __name__ == "__main__":
    main(sys.argv[1:])
