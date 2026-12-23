import { HAND_SHADER } from './handShader.ts';
import { approach, colorOfHue } from './motion.ts';
import type { VesselLook, VesselMotion } from './vesselLook.ts';

/** As many cards as the shader draws. */
const MOST = 5;
const VIOLET = 5.1;
/** The hue of each kind of card, in the order of the shader's: moon, tower and death. */
const HUES = [4.62, 1.05, 2.42];

/** Where the hues of a hand meet. Only their directions are blended, so nothing turns grey. */
export function blendHue(kinds: readonly number[]): number {
    let [x, y] = [0, 0];
    for (const [kind, hue] of HUES.entries()) {
        const weight = kinds.filter((other) => other === kind).length ** 1.5;
        x += Math.cos(hue) * weight;
        y += Math.sin(hue) * weight;
    }
    return Math.hypot(x, y) < 0.05 ? VIOLET : Math.atan2(y, x);
}

interface Card {
    kind: number;
    isHeld: boolean;
    /** From 0 to 1, as it appears. */
    there: number;
    /** From 0 to 1, as it burns away once it is spent. */
    gone: number;
    /** Its place, counted from the middle of the hand. */
    place: number;
}

export function createHandMotion(): VesselMotion {
    const cards: Card[] = Array.from({ length: MOST }, () => ({
        kind: 0,
        isHeld: false,
        there: 0,
        gone: 0,
        place: 0,
    }));
    /** Those held, from left to right. */
    let hand: Card[] = [];
    let [hue, hit, gain, power] = [VIOLET, 0, 0, 0];

    /** Those that are no longer held burn, and new ones come in on the right. */
    function deal(units: readonly number[]): void {
        const kept: Card[] = [];
        for (const card of hand) {
            if (card.kind === units[kept.length]) {
                kept.push(card);
                continue;
            }
            card.isHeld = false;
            // Not all at the same moment.
            card.gone = 0.02 + kept.length * 0.01 + cards.indexOf(card) * 0.024;
            hit = 0.7;
        }
        for (const kind of units.slice(kept.length, MOST)) {
            const free = cards.filter(({ isHeld }) => !isHeld);
            // If all are still burning, the one that is nearly gone makes room.
            const card =
                free.find(({ gone }) => gone === 0) ?? free.sort((a, b) => b.gone - a.gone)[0];
            if (!card) break;
            Object.assign(card, { kind, isHeld: true, there: 0, gone: 0 });
            kept.push(card);
            gain = 1;
        }
        hand = kept;
    }

    return {
        move({ units }, seconds) {
            if (units.length !== hand.length || units.some((kind, i) => kind !== hand[i]?.kind))
                deal(units);
            hit = approach(hit, 0, 6.5, seconds);
            gain = approach(gain, 0, 2.6, seconds);
            power = approach(power, hand.length / MOST, 5, seconds);
            // Drifts to its new hue in about a second, the short way round.
            const turn = blendHue(hand.map(({ kind }) => kind)) - hue;
            hue += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-3 * seconds));
            for (const card of cards) {
                card.there = approach(
                    card.there,
                    card.isHeld ? 1 : 0,
                    card.isHeld ? 6 : 30,
                    seconds,
                );
                if (card.gone > 0) {
                    card.gone += seconds * 2.1;
                    if (card.gone >= 1) card.gone = card.there = 0;
                }
            }
            for (const [index, card] of hand.entries()) {
                const goal = index - (hand.length - 1) / 2;
                card.place = card.there < 0.1 ? goal : approach(card.place, goal, 7, seconds);
            }
        },
        describe: () => ({
            uItems: cards.flatMap(({ kind, there, gone, place }) => [
                gone > 0 ? 1 : there,
                kind,
                gone,
                place,
            ]),
            uMood: colorOfHue(hue),
            uHit: hit,
            uGain: gain,
            uPower: power,
        }),
        get power() {
            return power;
        },
        get mood() {
            return colorOfHue(hue, 0.62, 0.2);
        },
    };
}

/** Tarot cards, burning in the colours of their kinds, in smoke of the hue of the whole hand. */
export const handLook: VesselLook = {
    holds: `${HAND_SHADER}
vec3 holds(vec2 p, float jitter, float pixel) { return cards(p, jitter).rgb; }
`,
    mist: `
vec3 ownMist(vec2 p, float cloud, float vein) {
  return vec3(.46, .22, 1.) * ramp(.3, .8, cloud) * .46 + uMood * vein * .60;
}
`,
    tint: [0.5, 0.24, 1],
    alloy: [0.5, 0.44, 0.66],
    showsAmount: false,
    createMotion: createHandMotion,
};
