import { shadeTheme } from '../shadeTheme.ts';
import { defineClass } from '../defineClass.ts';
import { CARD_THEME, HAND_SIZE, shuffleCards } from '../tarotCards.ts';

/** A witch whose spells are gestures, and whose cards are cut from dead screens. */
export const hexdealer = defineClass({
    name: 'Hexdealer',
    description: 'Deal the future, cheat a little, and walk away before it arrives',
    look: {
        color: 0xa868ff,
        light: { color: 0xc9a4ff, intensity: 12, range: 9 },
    },
    theme: shadeTheme(CARD_THEME, { hue: -20, light: 0.04 }),
    vessel: { style: 'hand', buffs: ['moon', 'tower', 'death'], full: HAND_SIZE },
    bodies: ['human', 'cervitaur', 'avian'],
    wears: ['pointedHat', 'tarotDeck'],
    // Her own hat, only better, clothes to walk away in, and a barrier. The staff has the lightning of her cards. Only
    // one pair of hooves is quick, as a cervitaur wears two.
    firstLoot: [
        { kind: 'couriersCyclingCap', affixes: [{ id: 'mighty' }] },
        { kind: 'couriersWindbreaker', affixes: [{ id: 'healthy' }] },
        { kind: 'emitterBelt' },
        { kind: 'couriersGripGloves', affixes: [{ id: 'hasty' }] },
        { kind: 'couriersLeggings', affixes: [{ id: 'humming' }] },
        { kind: 'couriersRunners', affixes: [{ id: 'quick' }] },
        { kind: 'couriersPanniers', affixes: [{ id: 'humming' }] },
        { kind: 'couriersHoofWraps', affixes: [{ id: 'quick' }] },
        { kind: 'couriersHoofWraps' },
        {
            kind: 'lightningStaff',
            affixes: [{ id: 'mighty' }, { id: 'searing' }, { id: 'mightAgainstShocked' }],
        },
    ],
    stats: { attackDamage: 5, spellPower: 10, criticalChance: 0.05, criticalDamage: 0.5 },
    skills: [
        'fabulousDraw',
        'judgement',
        'houseOfCards',
        'theWorld',
        'stackTheDeck',
        'pickACard',
        'fiftyTwoPickup',
        'theDevil',
    ],
    opensAt: { judgement: 2, theFool: 3, theWorld: 4, fiftyTwoPickup: 6, theDevil: 8 },
    secondary: 'theSpread',
    otherDodges: ['theFool'],
    recall: 'recall',
    respawnTime: 2,
    replay: { update: shuffleCards },
    dizzyFrom: 'dizzy',
    react: {
        damaged(ctx, { source }) {
            ctx.give(ctx.self, 'fighting');
            if (source !== ctx.self.id) ctx.give(ctx.self, 'provoked', 1, source);
        },
        anyHit: (ctx) => ctx.give(ctx.self, 'fighting'),
    },
});
