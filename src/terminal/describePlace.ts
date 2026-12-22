import type { Vec2 } from '../sim/world.ts';

const round = (value: number) => Math.round(value * 100) / 100;

/** A position as `tp` takes it. */
export const describePlace = ({ x, y }: Vec2): string => `${round(x)} ${round(y)}`;
