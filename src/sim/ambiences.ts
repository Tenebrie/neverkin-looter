/** What a place sounds like when nothing happens. Which sounds that means is known only to the client. */
export const AMBIENCES = ['harbourTown', 'sunkenHarbour', 'drownedMall'] as const;
export type Ambience = (typeof AMBIENCES)[number];
