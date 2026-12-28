/** What a place sounds like when nothing happens. Which sounds that means is known only to the client. */
export const AMBIENCES = ['harbourTown', 'sunkenHarbour', 'drownedMall', 'trainingHall'] as const;
export type Ambience = (typeof AMBIENCES)[number];

/** What a thing sounds like all the time, to whoever is near it. */
export type Hum = 'fire' | 'soup' | 'machine';
