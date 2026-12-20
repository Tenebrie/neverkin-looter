import type { BuffDef, SelfContext, SkillContext } from '../sim/api.ts';

/** The cards a Hexdealer draws. Those in her hand are buffs of the same names. */
export const CARDS = ['tower', 'death', 'moon'] as const;
export type Card = (typeof CARDS)[number];

export const HAND_SIZE = 5;
/** How often she draws one without doing anything. */
export const IDLE_DRAW_SECONDS = 4;

type Hand = Pick<SelfContext, 'stacksOf'>;

export const countCards = (self: Hand): number =>
    CARDS.reduce((sum, card) => sum + self.stacksOf(card), 0);

export function drawCard(self: SelfContext): void {
    if (countCards(self) >= HAND_SIZE) return;
    self.give(CARDS[Math.floor(self.random() * CARDS.length)] ?? 'tower');
}

/** Keeps her drawing until her hand is full. */
export function shuffleCards(self: SelfContext): void {
    if (countCards(self) < HAND_SIZE && self.stacksOf('shuffling') === 0) self.give('shuffling');
}

/** The hand she had when a skill took effect, card by card. */
export const getHand = ({ stacks }: Pick<SkillContext, 'stacks'>): Card[] =>
    CARDS.flatMap((card) => Array.from({ length: stacks[card] ?? 0 }, () => card));

export const CARD_PALETTES = {
    tower: { hot: 0xfff0b8, main: 0xffa62e, deep: 0x8a3a04 },
    death: { hot: 0xe6ffb0, main: 0x7fd83a, deep: 0x1f4a12 },
    moon: { hot: 0xf4f8ff, main: 0x8fb4ff, deep: 0x2a3a90 },
} as const;

export const tarotBuffs = {
    tower: {
        name: 'The Tower',
        description: 'Explodes.',
        icon: 'M8 21 L9 9 L7 9 L7 5 L9 5 L9 7 L11 7 L11 5 L13 5 L13 7 L15 7 L15 5 L17 5 L17 9 L15 9 L16 21 Z',
        look: { palette: CARD_PALETTES.tower, shape: 'card' },
        maxStacks: HAND_SIZE,
    },
    death: {
        name: 'Death',
        description: 'Withers whoever it hits.',
        icon: 'M12 3 A8 8 0 0 0 6 16 L8 17 L8 21 L16 21 L16 17 L18 16 A8 8 0 0 0 12 3 Z M9 13 A2 2 0 1 1 9.1 13 Z M15 13 A2 2 0 1 1 15.1 13 Z',
        look: { palette: CARD_PALETTES.death, shape: 'card' },
        maxStacks: HAND_SIZE,
    },
    moon: {
        name: 'The Moon',
        description: 'Slows whoever it hits.',
        icon: 'M15 3 A9.5 9.5 0 1 0 20 17 A8 8 0 0 1 15 3 Z',
        look: { palette: CARD_PALETTES.moon, shape: 'card' },
        maxStacks: HAND_SIZE,
    },
    shuffling: { seconds: IDLE_DRAW_SECONDS, onEnd: drawCard },
    moonstruck: {
        name: 'Moonstruck',
        description: 'Slowed.',
        look: { palette: CARD_PALETTES.moon, mark: 'moons' },
        seconds: 3,
        moveFactor: 0.45,
    },
} satisfies Record<string, BuffDef>;
