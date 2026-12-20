import { describe, expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Actor } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { createScene } from './scene.ts';

const body = { radius: 0.5, moveSpeed: 1, acceleration: 1, maxHealth: 10, skills: [] };
const content: Content = {
  room: { width: 10, height: 10 },
  actors: { hero: { ...body, team: 'players' }, dummy: { ...body, team: 'monsters' } },
  skills: {},
};
const origin = { x: 0, y: 0 };
const telegraph: SimEvent = {
  type: 'telegraph',
  source: 7,
  kind: 'hero',
  ability: 1,
  position: origin,
  radius: 2,
  seconds: 1,
};

function setup() {
  const scene = createScene(content, {});
  const areasAt = (time: number, shown: Actor[] = []) => scene.view(shown, origin, time).areas;
  return { scene, areasAt };
}

describe('telegraphs', () => {
  it('fill up and then disappear', () => {
    const { scene, areasAt } = setup();
    scene.record([telegraph], 100);
    expect(areasAt(115).map(({ radius }) => radius)).toEqual([2, 0.5]);
    expect(areasAt(145).map(({ radius }) => radius)).toEqual([2, 1.5]);
    expect(areasAt(160)).toEqual([]);
  });

  it('follow their target, and stay where it was last seen', () => {
    const { scene, areasAt } = setup();
    const target = spawnActor(createWorld(), content, 'dummy', { x: 3, y: 4 });
    scene.record([{ ...telegraph, follow: target.id }], 0);
    expect(areasAt(10, [target])[0]?.position).toEqual({ x: 3, y: 4 });
    expect(areasAt(20)[0]?.position).toEqual({ x: 3, y: 4 });
  });

  it('disappear only when their own ability is cancelled', () => {
    const { scene, areasAt } = setup();
    scene.record([telegraph], 0);
    scene.record([{ type: 'cancel', source: 7, ability: 2 }], 1);
    scene.record([{ type: 'cancel', source: 8, ability: 1 }], 1);
    expect(areasAt(2)).toHaveLength(2);
    scene.record([{ type: 'cancel', source: 7, ability: 1 }], 3);
    expect(areasAt(4)).toEqual([]);
  });
});
