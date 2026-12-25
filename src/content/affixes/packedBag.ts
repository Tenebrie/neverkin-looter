import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Packed: for whoever sees the bag as half-full, and never gets around to selling any of it.

const packed = {
    kind: 'suffix',
    family: 'packed',
    rollsOn: { back: 'any' },
    grows: true,
} as const satisfies AffixFamily;

const whilePacked = {
    text: '{stat} while your bag is at least half-full',
    holds: ({ bagFilled }: { bagFilled: number }) => bagFilled >= 0.5,
};

export const ofTheOptimist = defineAffix({
    ...packed,
    name: 'of the Optimist',
    tiers: [{ level: 1, min: 4, max: 6 }],
    when: { ...whilePacked, stats: (value) => ({ might: value }) },
});

export const ofExpressDelivery = defineAffix({
    ...packed,
    name: 'of Express Delivery',
    tiers: [{ level: 1, min: 3, max: 5 }],
    when: { ...whilePacked, stats: (value) => ({ haste: value }) },
});

export const ofThePackMule = defineAffix({
    ...packed,
    name: 'of the Pack Mule',
    tiers: [{ level: 1, min: 8, max: 12 }],
    when: { ...whilePacked, stats: (value) => ({ armor: value }) },
});
