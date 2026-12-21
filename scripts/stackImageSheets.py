"""Stacks the sheets of several `npm run images` runs into one picture, one row per run, to compare
styles at a glance.

    .venv/bin/python scripts/stackImageSheets.py <out.png> <run folder or sheet.png>...
"""

import sys
from pathlib import Path

from PIL import Image

# The page colour of the sheets, as in scripts/itemImageWorker.py.
PAGE = (12, 10, 26)


def main():
    out, *sources = sys.argv[1:]
    if not sources:
        sys.exit(__doc__)
    sheets = [Image.open(path / "sheet.png" if (path := Path(source)).is_dir() else path) for source in sources]
    width = max(sheet.width for sheet in sheets)
    stacked = Image.new("RGB", (width, sum(sheet.height for sheet in sheets)), PAGE)
    top = 0
    for sheet in sheets:
        stacked.paste(sheet, (0, top))
        top += sheet.height
    stacked.save(out)
    print(out)


if __name__ == "__main__":
    main()
