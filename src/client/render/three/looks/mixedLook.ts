import type { EffectView, Theme } from '../../renderer.ts';
import { between } from '../stage.ts';
import type { SweptArea } from '../sweptAreas.ts';
import type { Flying, HitView, Look, PartStart } from './elementLook.ts';

/** How large the strike of a mix is, compared with that of its element alone. What catches fire from it follows its path, so it is as large. */
const LARGER = 1.5;
/** Small ones come in numbers, so they grow less: the exponent of how small they are. */
const SMALLER = 1.35;
const enlargeBy = (size: number) => LARGER * Math.min(1, size ** (SMALLER - 1));
/** Where a trail begins to come in, in metres, as a strike is there at once: before it is laid, so that most of it shows from the start. */
const BEGINS = -0.5;
/** How much of the other is on what flies, which its path is lost in otherwise. */
const COATED = 0.75;
/** What bursts out of a hit, for one that shares its light with no others: how much, and in how many seconds. */
const BURST = { count: 18, within: 0.2 };
/** How far a strike goes around an explosion, as a part of its radius, and until which part of its time. */
const STRUCK = { reach: 1.05, until: 0.45 };

/** The same thing, but thicker. */
const thicken = (flying: Flying, { size = 1 }: PartStart): Flying => ({
    ...flying,
    thick: flying.thick * enlargeBy(size),
});

/**
 * What strikes as one element does, and leaves behind what another does: a bolt that sets the air on fire. `left` has to be
 * made with the path of the first, see `Look.path`, and `theme` has its colours.
 */
export function mixLooks(strike: Look, left: Look, theme: Theme): Look {
    const enlarge = <Start extends PartStart>(start: Start): Start => ({
        ...start,
        size: (start.size ?? 1) * enlargeBy(start.size ?? 1),
    });
    const sweep = (part: 'air' | 'trace') => (area: SweptArea) => {
        strike.swept[part](area);
        left.swept[part]({ ...area, theme });
    };
    return {
        ...strike,
        body(start) {
            const draw = strike.body(enlarge(start));
            return (flying, seconds) => draw(thicken(flying, start), seconds);
        },
        bright: Math.max(strike.bright, left.bright) * LARGER,
        pull: left.pull,
        coating(start) {
            const drawStrike = strike.coating(enlarge(start));
            const drawLeft = left.coating({ ...start, theme });
            return (flying, seconds) => {
                drawLeft({ ...flying, shown: flying.shown * COATED }, seconds);
                drawStrike(thicken(flying, start), seconds);
            };
        },
        trail(start) {
            // From the same place on, or one would not be on the path of the other.
            const both = { ...enlarge(start), begins: start.begins ?? BEGINS };
            const drawStrike = strike.trail(both);
            const drawLeft = left.trail({ ...both, theme });
            return (flying, seconds) => {
                drawStrike(flying, seconds);
                drawLeft(flying, seconds);
            };
        },
        edge(start) {
            const drawStrike = strike.edge(start);
            const drawLeft = left.edge({ ...start, theme });
            return (swing) => {
                drawLeft(swing);
                drawStrike(swing);
            };
        },
        swept: { air: sweep('air'), trace: sweep('trace') },
        spark(from, usual) {
            if (Math.random() < 0.5) strike.spark(from, usual);
            else left.spark(theme, usual);
        },
        fleck(from, usual) {
            strike.fleck(from, usual);
            left.fleck(theme, usual);
        },
        hit(hit, start) {
            const { share, size } = start;
            const drawStrike = strike.hit(hit, { ...start, size: size * LARGER });
            const drawLeft = left.hit({ ...hit, theme }, { ...start, size: size * LARGER });
            const { position, level, facing } = hit;
            for (let i = Math.ceil(BURST.count * share * size); i > 0; i--) {
                // Mostly on, and up.
                const angle = facing + between(-1.9, 1.9);
                const fast = between(0.6, 3.4) * size;
                left.fleck(theme, {
                    position: [position.x, level + between(-0.2, 0.25) * size, position.y],
                    velocity: [Math.cos(angle) * fast, between(1, 4.5), Math.sin(angle) * fast],
                    ...{
                        life: between(1, 1.8),
                        size: between(0.08, 0.17) * size ** 0.5,
                        color: [0, 0, 0, 0],
                    },
                    delay: between(0, BURST.within),
                });
            }
            return (now, seconds) => {
                drawLeft?.({ ...now, theme }, seconds);
                drawStrike?.(now, seconds);
            };
        },
        blast:
            typeof strike.blast === 'function'
                ? strike.blast
                : {
                      // It strikes in all directions out of the ball, while that still grows.
                      around(effect, start) {
                          const { radius } = effect;
                          const size = radius * STRUCK.reach;
                          const place = (now: EffectView): HitView => ({
                              ...now,
                              level: radius * 0.45,
                              progress: Math.min(1, now.progress / STRUCK.until),
                          });
                          const draw = strike.hit(place(effect), { ...start, isBlow: true, size });
                          return (now, seconds) => {
                              if (now.progress < STRUCK.until) draw?.(place(now), seconds);
                          };
                      },
                  },
        ground: left.ground === 'untouched' ? strike.ground : left.ground,
    };
}
