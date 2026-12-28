import { shadeTheme } from './shadeTheme.ts';
import type { Actor, BuffDef, SelfContext, SkillContext, TieDef } from '../sim/api.ts';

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

/** How long a card that hit someone Judged stays in them, which outlasts that. */
const STUCK_SECONDS = 7;
/** What each card around her takes off the damage that she takes. */
export const HOUSE = { seconds: 8, softens: 0.1, every: 0.4 };
export const WORLD_SECONDS = 6;
/** What a card deals to everyone where it lands, once it goes off. */
export const CARD_BLAST = { tower: 0.75, death: 0.475, moon: 0.475, radius: 2.1 };

export const countCards = (self: Hand): number =>
    CARDS.reduce((sum, card) => sum + self.stacksOf(card), 0);

const pickCard = (random: number): Card => CARDS[Math.floor(random * CARDS.length)] ?? 'tower';

/** The card that leaves her hand first, when they go one by one. */
export const getTopCard = (self: Hand): Card | undefined =>
    CARDS.find((card) => self.stacksOf(card) > 0);

type Spender = Hand & Pick<SelfContext, 'take'>;

/** Uses up one card. Every skill that plays cards goes through here or `spendHand`, as The World lets her keep them. */
export function spendCard(self: Spender, card: Card): void {
    if (self.stacksOf('theWorld') === 0) self.take(card, 1);
}

export function spendHand(self: Spender): void {
    if (self.stacksOf('theWorld') > 0) return;
    for (const card of CARDS) self.take(card);
}

/** Turns her whole hand into the card that she holds most of. If it is a tie, fate decides. */
export function stackHand(self: SelfContext): void {
    const count = countCards(self);
    const most = Math.max(...CARDS.map((card) => self.stacksOf(card)));
    const best = CARDS.filter((card) => self.stacksOf(card) === most);
    const wanted = best[Math.floor(self.random() * best.length)] ?? 'tower';
    for (const card of CARDS) if (card !== wanted) self.take(card);
    const missing = count - self.stacksOf(wanted);
    if (missing > 0) self.give(wanted, missing);
}

/** As many cards circle her as she holds, for as long as her house stands. */
function keepHouse(self: SelfContext): void {
    const wanted = self.stacksOf('houseOfCards') > 0 ? countCards(self) : 0;
    const now = self.stacksOf('circling');
    if (wanted > now) self.give('circling', wanted - now);
    else if (wanted < now) self.take('circling', now - wanted);
}

/** Draws the next card while she rests. */
function drawIdly(self: SelfContext): void {
    const card = CARDS.find((one) => self.stacksOf(NEXT[one]) > 0);
    if (!card || countCards(self) >= HAND_SIZE) return;
    self.take(NEXT[card]);
    self.give(card);
}

/** Always has a next card ready unless her hand is full, and fills it up out of combat. */
export function shuffleCards(self: SelfContext): void {
    keepHouse(self);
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

type Drawer = Pick<SkillContext, 'user' | 'give'>;

/** Whether there is room in her hand for another card. */
export const hasRoom = ({ user }: Pick<SkillContext, 'user'>): boolean =>
    countCards({ stacksOf: (buff) => user.buffs[buff]?.stacks ?? 0 }) < HAND_SIZE;

/** Puts a card in her hand that isn't the next one, which stays the next. */
export function takeCard(ctx: Drawer, card: Card): void {
    if (hasRoom(ctx)) ctx.give(ctx.user, card);
}

/** Cards that stick in someone Judged, to go off once more with them. */
const STUCK = { tower: 'stuckTower', death: 'stuckDeath', moon: 'stuckMoon' } as const;

/** How many of a card were stuck in someone, by the buffs that they had. */
export const countStuck = ({ stacks }: Pick<SkillContext, 'stacks'>, card: Card): number =>
    stacks[STUCK[card]] ?? 0;

/** Pulls out every card that is stuck in someone, before they are Judged anew. */
export function pullOutCards({ takeFrom }: Pick<SkillContext, 'takeFrom'>, target: Actor): void {
    for (const card of CARDS) takeFrom(target, STUCK[card]);
}

/** What a card does to everyone it hits, apart from damage. */
export function applyCard({ give }: Pick<SkillContext, 'give'>, card: Card, target: Actor): void {
    if ('judged' in target.buffs) give(target, STUCK[card]);
    if (card === 'death') give(target, 'withered');
    if (card === 'moon') give(target, 'slowed');
}

/** The hand she had when a skill took effect, card by card. */
export const getHand = ({ stacks }: Pick<SkillContext, 'stacks'>): Card[] =>
    CARDS.flatMap((card) => Array.from({ length: stacks[card] ?? 0 }, () => card));

/** For all that she does with the cards in her hand. */
export const CARD_THEME = { hot: 0xf6e8ff, main: 0xa868ff, deep: 0x3c1490 } as const;
/** For skills that are a card themselves, one of the Major Arcana, in the gold of their edges. */
export const ARCANA_THEME = { hot: 0xffffff, main: 0xffe27a, deep: 0x9a6a10 } as const;
export const CARD_THEMES = {
    tower: { hot: 0xfff0b8, main: 0xffa62e, deep: 0x8a3a04 },
    death: { hot: 0xe6ffb0, main: 0x7fd83a, deep: 0x1f4a12 },
    moon: { hot: 0xf4f8ff, main: 0x8fb4ff, deep: 0x2a3a90 },
} as const;

/** Colours a skill by the card that leaves her hand first. In the order of `getTopCard`. */
export const TOP_CARD_COLORS = {
    tower: { theme: CARD_THEMES.tower },
    death: { theme: CARD_THEMES.death },
    moon: { theme: CARD_THEMES.moon },
};

/** What every card shows when it goes off, see `SkillVfx.variants`. */
export const CARD_VARIANTS = {
    tower: { theme: CARD_THEMES.tower, explosion: 'burst' },
    death: { theme: CARD_THEMES.death, explosion: 'curse' },
    moon: { theme: CARD_THEMES.moon, explosion: 'moonburst' },
} as const;

/** Colours a skill by the card that comes next, see `SkillVfx.withBuff`. */
export const NEXT_CARD_COLORS = {
    [NEXT.tower]: { theme: CARD_THEMES.tower },
    [NEXT.death]: { theme: CARD_THEMES.death },
    [NEXT.moon]: { theme: CARD_THEMES.moon },
};

const cards = {
    tower: {
        name: 'The Tower',
        description: 'Explodes.',
        icon: 'M8 21 L9 9 L7 9 L7 5 L9 5 L9 7 L11 7 L11 5 L13 5 L13 7 L15 7 L15 5 L17 5 L17 9 L15 9 L16 21 Z',
        theme: CARD_THEMES.tower,
        tile: 'card',
        maxStacks: HAND_SIZE,
    },
    death: {
        name: 'Death',
        description: 'Enemies hit are Withered',
        // Not where something explodes on death.
        onlyWhereMarked: true,
        icon: 'M12 3 A8 8 0 0 0 6 16 L8 17 L8 21 L16 21 L16 17 L18 16 A8 8 0 0 0 12 3 Z M9 13 A2 2 0 1 1 9.1 13 Z M15 13 A2 2 0 1 1 15.1 13 Z',
        theme: CARD_THEMES.death,
        tile: 'card',
        maxStacks: HAND_SIZE,
    },
    moon: {
        name: 'The Moon',
        description: 'Enemies hit are Slowed',
        icon: 'M15 3 A9.5 9.5 0 1 0 20 17 A8 8 0 0 1 15 3 Z',
        theme: CARD_THEMES.moon,
        tile: 'card',
        maxStacks: HAND_SIZE,
    },
} satisfies Record<Card, BuffDef>;

const asNext = (def: BuffDef & Required<Pick<BuffDef, 'name'>>): BuffDef => ({
    ...def,
    name: `Next: ${def.name}`,
    tile: 'nextCard',
    maxStacks: 1,
});

const asStuck = ({
    name,
    icon,
    theme,
}: Pick<BuffDef, 'icon' | 'theme'> & { name: string }): BuffDef => ({
    name: `Stuck: ${name}`,
    description: 'Goes off once more when its owner’s judgement comes',
    onlyWhereMarked: true,
    ...(icon !== undefined && { icon }),
    ...(theme && { theme }),
    vfx: { mark: 'stuckCards', full: 4 },
    seconds: STUCK_SECONDS,
    maxStacks: 20,
});

/** Cards that lie on the ground, from her to where they are. */
export const FLOOR = { tower: 'floorTower', death: 'floorDeath', moon: 'floorMoon' } as const;
const asLying = (card: Card): TieDef => ({
    seconds: 6,
    theme: CARD_THEMES[card],
    vfx: { style: 'lyingCard' },
});
export const tarotTies = {
    [FLOOR.tower]: asLying('tower'),
    [FLOOR.death]: asLying('death'),
    [FLOOR.moon]: asLying('moon'),
} satisfies Record<string, TieDef>;

const HOUSE_THEME = shadeTheme(CARD_THEME, { hue: 18, light: 0.02 });

export const tarotBuffs = {
    ...cards,
    [STUCK.tower]: asStuck(cards.tower),
    [STUCK.death]: asStuck(cards.death),
    [STUCK.moon]: asStuck(cards.moon),
    houseOfCards: {
        name: 'House of Cards',
        description: `Each card in your hand takes ${HOUSE.softens * 100}% off the damage you take. When you are hit, one of them jumps at whoever did it.`,
        onlyWhereMarked: true,
        icon: 'M11 1.5 L13 1.5 L16.6 10 L14.4 10 L12 4.4 L9.6 10 L7.4 10 Z M5 11.3 L19 11.3 L19 13 L5 13 Z M6 14.3 L8 14.3 L11.6 22.5 L9.4 22.5 L7 17 L4.6 22.5 L2.4 22.5 Z M16 14.3 L18 14.3 L21.6 22.5 L19.4 22.5 L17 17 L14.6 22.5 L12.4 22.5 Z',
        theme: HOUSE_THEME,
        seconds: HOUSE.seconds,
        react: {
            hitTaken(ctx, { source }) {
                const { self } = ctx;
                const hand: Spender = {
                    stacksOf: (buff) => ctx.stacksOf(self, buff),
                    take: (buff, stacks) => ctx.take(self, buff, stacks),
                };
                const card = getTopCard(hand);
                if (!card || source === self.id || ctx.stacksOf(self, 'jumped') > 0) return;
                ctx.cast('jumpingCard', source);
                ctx.give(self, 'jumped');
                spendCard(hand, card);
            },
        },
    },
    /** One for every card, see `keepHouse`. */
    circling: {
        theme: HOUSE_THEME,
        vfx: { mark: 'cardRing', full: HAND_SIZE },
        maxStacks: HAND_SIZE,
        damageTaken: 1 - HOUSE.softens,
    },
    /** A card has just jumped, and the next one waits a moment. */
    jumped: { seconds: HOUSE.every },
    theWorld: {
        name: 'The World',
        description: 'Cards you play stay in your hand',
        onlyWhereMarked: true,
        icon: 'M12 1 A11 11 0 1 0 12.01 1 Z M12 3.6 A8.4 8.4 0 1 1 11.99 3.6 Z M12 5 L13.6 10.4 L19 12 L13.6 13.6 L12 19 L10.4 13.6 L5 12 L10.4 10.4 Z',
        theme: shadeTheme(ARCANA_THEME, { hue: -8, light: 0.06 }),
        vfx: { mark: 'halo' },
        seconds: WORLD_SECONDS,
    },
    nextTower: asNext(cards.tower),
    nextDeath: asNext(cards.death),
    nextMoon: asNext(cards.moon),
    /** She hit someone or was hurt, not long ago. */
    fighting: { seconds: REST_SECONDS },
    shuffling: { seconds: IDLE_DRAW_SECONDS, replay: { end: drawIdly } },
} satisfies Record<string, BuffDef>;
