import type { Actor, BuffDef, SelfContext, SkillContext } from '../sim/api.ts';

/** The cards a Hexdealer draws. Those in her hand are buffs of the same names. */
export const CARDS = ['tower', 'death', 'moon'] as const;
export type Card = (typeof CARDS)[number];

export const HAND_SIZE = 5;
/** How long she has to be left alone before she draws by herself, and how quickly she then does. */
const REST_SECONDS = 4;
const IDLE_DRAW_SECONDS = 1;

/** The card that comes next is a buff too, under another name. */
const NEXT = { tower: 'nextTower', death: 'nextDeath', moon: 'nextMoon' } as const;

type Hand = Pick<SelfContext, 'stacksOf'>;

export const countCards = (self: Hand): number =>
    CARDS.reduce((sum, card) => sum + self.stacksOf(card), 0);

const pickCard = (random: number): Card => CARDS[Math.floor(random * CARDS.length)] ?? 'tower';

/** Draws the next card while she rests. */
function drawIdly(self: SelfContext): void {
    const card = CARDS.find((one) => self.stacksOf(NEXT[one]) > 0);
    if (!card || countCards(self) >= HAND_SIZE) return;
    self.take(NEXT[card]);
    self.give(card);
}

/** Always has a next card ready unless her hand is full, and fills it up out of combat. */
export function shuffleCards(self: SelfContext): void {
    const next = CARDS.filter((card) => self.stacksOf(NEXT[card]) > 0);
    if (countCards(self) >= HAND_SIZE) {
        for (const card of next) self.take(NEXT[card]);
        self.take('shuffling');
        return;
    }
    if (next.length === 0) self.give(NEXT[pickCard(self.random())]);
    if (self.stacksOf('fighting') > 0) self.take('shuffling');
    else if (self.stacksOf('shuffling') === 0) self.give('shuffling');
}

/** The card that was next when a skill took effect. None if her hand was full. */
export const getNextCard = ({ stacks }: Pick<SkillContext, 'stacks'>): Card | undefined =>
    CARDS.find((card) => (stacks[NEXT[card]] ?? 0) > 0);

/** Puts the next card in her hand, and gets another one ready if there is room for it. */
export function drawNextCard(
    { user, give, takeFrom, random }: Pick<SkillContext, 'user' | 'give' | 'takeFrom' | 'random'>,
    card: Card,
): void {
    const count = () => countCards({ stacksOf: (buff) => user.buffs[buff]?.stacks ?? 0 });
    takeFrom(user, NEXT[card]);
    if (count() >= HAND_SIZE) return;
    give(user, card);
    if (count() < HAND_SIZE) give(user, NEXT[pickCard(random())]);
}

/** What a card does to everyone it hits, apart from damage. */
export function applyCard({ give }: Pick<SkillContext, 'give'>, card: Card, target: Actor): void {
    if (card === 'death') give(target, 'withered');
    if (card === 'moon') give(target, 'moonstruck');
}

/** The hand she had when a skill took effect, card by card. */
export const getHand = ({ stacks }: Pick<SkillContext, 'stacks'>): Card[] =>
    CARDS.flatMap((card) => Array.from({ length: stacks[card] ?? 0 }, () => card));

export const CARD_PALETTES = {
    tower: { hot: 0xfff0b8, main: 0xffa62e, deep: 0x8a3a04 },
    death: { hot: 0xe6ffb0, main: 0x7fd83a, deep: 0x1f4a12 },
    moon: { hot: 0xf4f8ff, main: 0x8fb4ff, deep: 0x2a3a90 },
} as const;

/** How every card looks when it goes off, see `SkillLook.variants`. */
export const CARD_VARIANTS = {
    tower: { palette: CARD_PALETTES.tower, explosion: 'burst' },
    death: { palette: CARD_PALETTES.death, explosion: 'curse' },
    moon: { palette: CARD_PALETTES.moon, explosion: 'moonburst' },
} as const;

/** Colours a skill by the card that comes next, see `SkillLook.withBuff`. */
export const NEXT_CARD_COLORS = {
    [NEXT.tower]: { palette: CARD_PALETTES.tower },
    [NEXT.death]: { palette: CARD_PALETTES.death },
    [NEXT.moon]: { palette: CARD_PALETTES.moon },
};

const cards = {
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
} satisfies Record<Card, BuffDef>;

const asNext = (def: BuffDef & Required<Pick<BuffDef, 'name' | 'look'>>): BuffDef => ({
    ...def,
    name: `Next: ${def.name}`,
    look: { ...def.look, shape: 'nextCard' },
    maxStacks: 1,
});

export const tarotBuffs = {
    ...cards,
    nextTower: asNext(cards.tower),
    nextDeath: asNext(cards.death),
    nextMoon: asNext(cards.moon),
    /** She hit someone or was hurt, not long ago. */
    fighting: { seconds: REST_SECONDS },
    shuffling: { seconds: IDLE_DRAW_SECONDS, onEnd: drawIdly },
    moonstruck: {
        name: 'Moonstruck',
        description: 'Slowed.',
        look: { palette: CARD_PALETTES.moon, mark: 'moons' },
        seconds: 3,
        moveFactor: 0.45,
    },
} satisfies Record<string, BuffDef>;
