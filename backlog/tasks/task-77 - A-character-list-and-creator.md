---
id: TASK-77
title: A character list and creator
status: In Progress
assignee: []
created_date: '2026-12-23T12:34:02Z'
updated_date: '2026-12-23T13:10:45Z'
field_updated_at:
  content: '2026-12-23T13:10:43.688Z'
  status: '2026-12-23T13:10:45.131Z'
labels: []
dependencies:
  - TASK-67
priority: high
type: feature
ordinal: 46040
workflow_history:
  - at: '2026-12-23T12:34:03Z'
    status: To Do
  - at: '2026-12-23T13:10:45Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-23): create characters by choosing a class and a body, and pick one from a list to play, such as one alone and one with a friend.

The save file already holds a list of characters per player, of which one is used. This would also solve what is left of TASK-9. The list and choosing a class can come first, and choosing a body once class and body are apart.

Decided by the user (2026-12-23):

- A class is fixed once a character is created. Another class means another character. The debug terminal can still switch.
- A character's gender is female, male or non-binary, as an explicit choice.
- To choose when creating one: name, class, body type and gender. No more than that for now.

How it is built (lead developer):

- **An actor knows its class and its body.** `Actor.kind` stays the class for players, and `Actor.body` and `Actor.gender` are new. `getActorDef(content, actor)` takes the actor, puts the class and the body together, and remembers the result. What reads it doesn't have to know.
- **A class** holds name, description, skills, hooks, vessel, stats and starting items. **A body** holds slots, size, speed, health and one model per class and gender. A class lists the bodies whose animations can carry its skills. For now that is one each, until skills name gestures (TASK-69).
- **The server sends the list of characters** when someone connects, and they are in no world until they play or create one. A tab remembers which one it plays, so a reload goes straight back in.
- **One character is played by one window at a time.** What lies in the town and the open rift level belong to the world, as before.
- **Older characters** get their class's usual body, female, and the name of their class.
<!-- SECTION:DESCRIPTION:END -->
