"""How alike sounds are, for finding variations of one that the user likes.

    npm run sounds:alike -- <new.wav> <liked.wav> [more liked ones]
    npm run sounds:alike -- --words "a deep impact, bubbling acid" <file.wav>

It tells near twins and strangers. In between it can't: whatever is there goes to the user, on the pile. With several liked
ones, it also says how alike those are. It says as well how much of each is high, as that tires at every attack. With --words, it says which description fits best, which works for real things such as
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
# Seconds that are listened to, from where it is first loud. What comes before is silence, and what comes later is a tail.
MOST = 0.55
# How loud that is, as a part of its peak.
BEGINS_AT = 0.1
# From here on up is what tires, in Hz.
HIGH = 2000
# Alike like twins, and like strangers, by what the user said of the few that were tried.
TWINS = 0.8
STRANGERS = 0.6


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
    samples = resample_poly(samples, RATE // shared, rate // shared).astype(np.float32)
    begins = int(np.argmax(np.abs(samples) > np.abs(samples).max() * BEGINS_AT))
    return samples[begins : begins + int(RATE * MOST)]


def get_highs(path):
    """How much of a sound's energy is high, from 0 to 1."""
    import numpy as np

    samples = load(path)
    power = np.abs(np.fft.rfft(samples)) ** 2
    return float(power[np.fft.rfftfreq(len(samples), 1 / RATE) >= HIGH].sum() / power.sum())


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
    verdict = "a twin" if alike >= TWINS else "a stranger" if alike < STRANGERS else "for the user to hear"
    print(f"{Path(new).stem}: {alike:.2f} like the liked ones, {get_highs(new):.0%} high: {verdict}")
    for path, one in zip(liked, heard):
        others = [float(one @ other) for other in heard if other is not one]
        among = f"{sum(others) / len(others):.2f} like the others, " if others else ""
        print(f"  {Path(path).stem}: {among}{get_highs(path):.0%} high")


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
