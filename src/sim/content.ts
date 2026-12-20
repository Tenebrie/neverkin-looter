/** The shapes of content the simulation needs. The values live in `src/content`. */
export interface Content {
  room: RoomDef;
  actors: Readonly<Record<string, ActorDef>>;
}

/** A rectangular room centred on the origin, in world units. */
export interface RoomDef {
  width: number;
  height: number;
}

export interface ActorDef {
  radius: number;
  /** Units per second. */
  moveSpeed: number;
  /** Units per second squared. Also used for stopping and turning. */
  acceleration: number;
}

export function actorDef(content: Content, kind: string): ActorDef {
  const def = content.actors[kind];
  if (!def) throw new Error(`Unknown actor kind: ${kind}`);
  return def;
}
