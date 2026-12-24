"""The Extra part of Slackwater Row, where nothing is needed by anyone, for `npm run models:slackwater`."""

import math

from slackwaterDecks import (
    CREAM,
    SEAM,
    Deck,
    add_bed,
    add_cleat,
    add_edge_bolts,
    add_hull,
    add_paint,
    add_planks,
    blot,
    worn_strip,
)

GREENISH = ((0.44, 0.52, 0.47), (0.48, 0.55, 0.49), (0.42, 0.50, 0.48), (0.50, 0.55, 0.47))
CHALK = tuple(c * 0.92 for c in CREAM)


def build_choir_raft():
    """A raft of 8.6 x 4 m for a choir, which stands along its north edge. Five lines are painted along in
    front of them, with the notes that they know."""
    piece = Deck("choirRaft", 8.6, 4, ((2.9, 1.4, 0.4), (-3.4, 1.1, 0.35)))
    rng = piece.random
    edge = 0.24
    left, right, top, bottom = -4.3 + edge, 4.3 - edge, -2 + edge, 2 - edge
    add_bed(piece, [(left, right, top, bottom)], color=SEAM)
    add_planks(piece, (left, right, top, bottom), GREENISH, width=(0.27, 0.34), length=(1.8, 3.4), along_x=True, vary=0.03)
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
    add_hull(piece, (0.40, 0.50, 0.44), (0.72, 0.68, 0.55), (0.46, 0.50, 0.44), trim_width=edge)
    add_edge_bolts(piece, 0.12, 1.4)
    for x, z, along_x in ((-4.18, 0.9, False), (4.18, -0.6, False), (1.2, 1.88, True)):
        add_cleat(piece, x, z, along_x)
    return piece


PIECES = [build_choir_raft]
