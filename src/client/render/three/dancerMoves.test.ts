import { BODIES, testMovesOf } from './testBodyMoves.ts';

testMovesOf(BODIES.filter((name) => name.startsWith('dancer')));
