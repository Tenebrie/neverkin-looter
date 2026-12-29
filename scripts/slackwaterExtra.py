"""The Extra part of Slackwater Row, where nothing is needed by anyone, for `npm run models:slackwater`."""

import math

from deckShapes import (
    CREAM,
    KEEL,
    Age,
    Deck,
    add_bed,
    add_cleat,
    add_paint,
    add_sides,
    blot,
    lay_boards,
    lay_edge_bolts,
    lay_rim,
    let_age,
    shade_of,
    worn_strip,
)

GREENISH = ((0.44, 0.52, 0.47), (0.48, 0.55, 0.49), (0.42, 0.50, 0.48), (0.50, 0.55, 0.47))
CHALK = tuple(c * 0.92 for c in CREAM)


# Damp from all sides, as it lies low, and worn only where an audience would stand.
RAFT_AGE = Age(
    ways=(((-3.2, 0.9), (3.4, 1.1)),),
    bare=(0.62, 0.62, 0.52),
    rub=0.35,
    reach=0.8,
    shores={"west": 0.7, "east": 0.7, "south": 0.35},
    rust=0.2,
)


def build_choir_raft():
    """A raft of 8.6 x 4 m for a choir, which stands along its north edge. Five lines are painted along in
    front of them, with the notes that they know."""
    piece = Deck("choirRaft", 8.6, 4, ((2.9, 1.4, 0.4), (-3.4, 1.1, 0.35)))
    let_age(piece, RAFT_AGE)
    rng = piece.random
    edge = 0.24
    left, right, top, bottom = -4.3 + edge, 4.3 - edge, -2 + edge, 2 - edge
    add_bed(piece, [(-4.29, 4.29, -1.99, 1.99)], shade_of(GREENISH))
    lay_boards(piece, (left, right, top, bottom), GREENISH, width=(0.27, 0.34), length=(1.8, 3.4), gap=0.01, along_x=True)
    first, last, middle, apart = -2.4, 4.0, 0.55, 0.17
    for i in range(5):
        z = middle + (i - 2) * apart
        add_paint(piece, worn_strip(rng, (first, z), (last, z), 0.03, 0.25), CHALK, y=0.008)
    # One under each singer, higher for a higher voice.
    for i, step in enumerate((-4, -3, -2, 0, 1, 3, 4, 5)):
        x, z = -2.1 + i * 0.87, middle - step * apart / 2
        add_paint(piece, [blot(rng, x, z, 0.1, 0.075, 7)], CHALK, y=0.02)
        down = 1 if step >= 0 else -1
        side = -0.085 if step >= 0 else 0.085
        add_paint(piece, worn_strip(rng, (x + side, z), (x + side, z + down * 0.46), 0.026, 0.1), CHALK, y=0.012)
    lay_rim(piece, edge, 0.03, (0.50, 0.55, 0.46), {"aged": True}, broken={"west": ((-0.9, -0.4),)})
    add_sides(piece, ((-0.2, KEEL, 0.07, (0.40, 0.50, 0.44)), (-0.27, -0.37, 0.055, (0.72, 0.68, 0.55))), surface="wood")
    lay_edge_bolts(piece, 0.12, 1.4)
    for x, z, along_x in ((-4.18, 0.9, False), (4.18, -0.6, False), (1.2, 1.88, True)):
        add_cleat(piece, x, z, along_x)
    return piece


PIECES = [build_choir_raft]
