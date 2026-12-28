import { shadeTheme } from '../shadeTheme.ts';
import { defineClass } from '../defineClass.ts';
import { LEAF_THEME } from '../forestLook.ts';
import { gainSapForFriend, gainSapWhenHurt, raiseSap, SAP_LIMIT } from '../treeSap.ts';

/** A dryad from the deep forests of Poland, with the patience of a tree. */
export const warden = defineClass({
    name: 'Warden',
    description: 'Hold the front, throw enemies around, and heal what they do to you',
    look: {
        color: 0x6fca4f,
        light: { color: 0xd8ffa0, intensity: 12, range: 9 },
    },
    theme: shadeTheme(LEAF_THEME, { hue: 13, light: 0.06 }),
    vessel: { style: 'sap', buffs: ['sap'], full: SAP_LIMIT },
    bodies: ['cervitaur', 'human', 'avian'],
    wears: ['ashSpear'],
    // Sturdy work clothes that hit back, with more sap to spend. The staff is as good as her spear, from afar. Only one
    // pair of hooves is quick, as she wears two.
    firstLoot: [
        { kind: 'gardenersStrawHat', affixes: [{ id: 'mighty' }] },
        { kind: 'gardenersSmock', affixes: [{ id: 'spiked' }] },
        { kind: 'ropeBelt', affixes: [{ id: 'resinous' }] },
        { kind: 'gardenersGloves', affixes: [{ id: 'hasty' }] },
        { kind: 'gardenersSkirt', affixes: [{ id: 'healthy' }] },
        { kind: 'gardenersClogs', affixes: [{ id: 'quick' }] },
        { kind: 'gardenersBaskets', affixes: [{ id: 'healthy' }] },
        { kind: 'gardenersHoofSocks', affixes: [{ id: 'quick' }] },
        { kind: 'gardenersHoofSocks' },
        { kind: 'harbourCutlass', affixes: [{ id: 'mighty' }] },
        { kind: 'harbourCutlass', affixes: [{ id: 'overgrown' }] },
    ],
    stats: {
        attackDamage: 5,
        spellPower: 10,
        criticalChance: 0.05,
        criticalDamage: 0.5,
        thorns: 4,
    },
    skills: [
        'aerialSlam',
        'hindKick',
        'sapflow',
        'stampede',
        'hoofboop',
        'hoofboxing',
        'guardiansFury',
        'natureReserve',
        'naturalNuisance',
    ],
    opensAt: { hindKick: 2, natureReserve: 3, stampede: 4, guardiansFury: 6, naturalNuisance: 8 },
    secondary: 'pinningSpear',
    recall: 'recall',
    respawnTime: 2,
    replay: { update: raiseSap },
    dizzyFrom: 'dizzy',
    react: { damaged: gainSapWhenHurt, allyDamaged: gainSapForFriend },
});
