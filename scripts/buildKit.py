"""Exports a kit, one GLB per piece, for `npm run models:slackwater` and `npm run models:harbour`:

    blender -b --factory-startup --python-exit-code 1 \
        --python scripts/buildKit.py -- <folder> [piece names]

Without names, every piece. The kit is called as its folder is, and every `<kit>*.py` next to this
file adds pieces to it, as a list called PIECES of functions that return a Piece. `slackwaterKit.py`
has the shapes that all kits are made of.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from slackwaterKit import export  # noqa: E402

folder, *wanted = sys.argv[sys.argv.index("--") + 1 :]
folder = os.path.abspath(folder)
os.makedirs(folder, exist_ok=True)
kit = os.path.basename(folder)
found = set()
for file in sorted(os.listdir(HERE)):
    if not (file.startswith(kit) and file.endswith(".py")):
        continue
    for build in importlib.import_module(file[:-3]).PIECES:
        # build_plank_deck makes plankDeck.
        first, *rest = build.__name__.removeprefix("build_").split("_")
        name = first + "".join(word.capitalize() for word in rest)
        if name in found:
            raise SystemExit(f"Two pieces are called {name}")
        found.add(name)
        if wanted and name not in wanted:
            continue
        piece = build()
        if piece.name != name:
            raise SystemExit(f"{build.__name__} makes a piece called {piece.name}")
        export(piece, folder)
unknown = set(wanted) - found
if unknown:
    raise SystemExit(f"There is no piece called {', '.join(sorted(unknown))}")
