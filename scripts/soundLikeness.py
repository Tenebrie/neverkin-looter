"""How alike sounds are, for finding variations of one that the user likes.

    npm run sounds:alike -- <new.wav> <liked.wav> [more liked ones]
    npm run sounds:alike -- --kinds <file.wav> [more files]
    npm run sounds:alike -- --words "a deep impact, a slide whistle" <file.wav> [more files]

It tells near twins and strangers. In between it can't: whatever is there goes to the user, on the pile. With several liked
ones, it also says how alike those are. It says as well how much of each is high, as that tires at every attack.

With --kinds, it says what a sound is, out of the usual kinds, and whether it is sure. Believe it if it is, and nothing if it isn't. --words
adds descriptions to those kinds. It knows real things, such as footsteps, shots and swords, and no magic: it takes acid and ice for something else. See
"Borrowed ears" in docs/soundPlan.md for how well, and for what is allowed.

Two models listen, on this machine only, and nothing is kept: laion/larger_clap_general in ~/.cache/entailorment-ears/clap, and for kinds also
facebook/pe-av-base in ~/.cache/entailorment-ears/pe-av-base.
"""

import os
import sys
import warnings
from math import gcd
from pathlib import Path

MODELS = Path.home() / ".cache/entailorment-ears"
MODEL = MODELS / "clap"
SECOND_MODEL = MODELS / "pe-av-base"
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
# What sounds are told apart by, as --kinds.
KINDS = [
    "water splashing and bubbling",
    "a footstep",
    "acid bubbling and sizzling",
    "a burst of fire",
    "ice cracking and shattering",
    "an electric zap",
    "a gunshot",
    "a blade stabbing into wet flesh",
    "a punch hitting a body",
    "leaves and plants being grabbed",
    "cloth and leather rustling",
    "a whoosh of something swung through the air",
    "coins jingling",
    "dice rolling on a table",
    "a magical chime",
]
# Seconds of silence around what is listened to for its kind. Without it, the models miss how a sound begins.
SILENCE = (0.25, 1)
# How far the best kind has to be ahead of the next to be sure. Then 95% of free recordings were named right.
SURE = 0.6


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
        return self.listen(load(path))

    def listen(self, samples):
        return self._measure(self.model.get_audio_features, audio=samples, sampling_rate=RATE)[0]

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


class SecondEars:
    """The part of PE-AV that listens and reads. The rest of it watches, and would need more packages."""

    def __init__(self):
        import json

        from safetensors import safe_open
        from transformers import AutoTokenizer, PeAudioConfig, PeAudioFeatureExtractor, PeAudioModel

        config = json.loads((SECOND_MODEL / "config.json").read_text())
        self.model = PeAudioModel(
            PeAudioConfig(text_config=config["text_config"], audio_config=config["audio_video_config"]["audio_config"])
        )
        with safe_open(SECOND_MODEL / "model.safetensors", "pt") as file:
            names = set(file.keys())
            # What it reads with is shared with the part that watches, and so has another name there.
            kept = {
                name: file.get_tensor(f"audio_model.{name}" if f"audio_model.{name}" in names else name)
                for name in self.model.state_dict()
            }
        self.model.load_state_dict(kept)
        self.model = self.model.float().eval()
        self.extract = PeAudioFeatureExtractor.from_pretrained(SECOND_MODEL, local_files_only=True)
        self.tokenize = AutoTokenizer.from_pretrained(SECOND_MODEL, local_files_only=True)

    def listen(self, samples):
        import torch

        with torch.no_grad():
            given = self.extract([samples], sampling_rate=RATE, return_tensors="pt", padding=True)
            heard = self.model.get_audio_embeds(given["input_values"], padding_mask=given.get("padding_mask"))
        return torch.nn.functional.normalize(heard, dim=-1).numpy()[0]

    def read(self, words):
        import torch

        with torch.no_grad():
            given = self.tokenize([f"This is a sound of {one}" for one in words], return_tensors="pt", padding=True)
            states = self.model.text_model(**given, output_hidden_states=True).hidden_states
            read = self.model.text_audio_head(states[-1][:, 0])
        return torch.nn.functional.normalize(read, dim=-1).numpy()


def tell_kinds(both, words, paths):
    import numpy as np

    kinds = [*words, *KINDS]
    read = [ears.read(kinds) for ears in both]
    for path in paths:
        samples = np.pad(load(path), [int(RATE * seconds) for seconds in SILENCE])
        fits = 0
        for ears, meant in zip(both, read):
            one = meant @ ears.listen(samples)
            fits = fits + (one - one.mean()) / one.std() / len(both)
        best = np.argsort(-fits)[:3]
        is_sure = fits[best[0]] - fits[best[1]] >= SURE
        said = kinds[best[0]] if is_sure else "not sure: " + ", or ".join(kinds[one] for one in best)
        print(f"{Path(path).stem}: {said}")


def main(given):
    mode = given[0] if given[:1] in (["--words"], ["--kinds"]) else None
    if len(given) < (3 if mode == "--words" else 2):
        sys.exit(__doc__)
    for model in [MODEL, SECOND_MODEL] if mode else [MODEL]:
        if not model.exists():
            sys.exit(f"The model isn't in {model}")
    ears = Ears()
    if mode is None:
        compare(ears, given[0], given[1:])
    else:
        words = [one.strip() for one in given[1].split(",")] if mode == "--words" else []
        tell_kinds([ears, SecondEars()], words, given[2:] if words else given[1:])


if __name__ == "__main__":
    main(sys.argv[1:])
