---
id: TASK-46
title: 'Edit mode: change wording and leave notes in the game'
status: Done
assignee: []
created_date: '2026-12-22T12:45:08Z'
updated_date: '2026-12-23T12:06:48Z'
field_updated_at:
  status: '2026-12-22T17:06:28.673Z'
  content: '2026-12-23T12:06:48.935Z'
labels:
  - tech
  - tooling
  - ui
milestone: m-0
dependencies: []
ordinal: 16040
workflow_history:
  - at: '2026-12-22T12:45:08Z'
    status: To Do
  - at: '2026-12-22T14:01:08Z'
    from: To Do
    status: In Progress
  - at: '2026-12-22T14:18:02Z'
    from: In Progress
    status: Acceptance
  - at: '2026-12-22T17:06:28Z'
    from: Acceptance
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The user's idea (2026-12-22): change wording and small elements in the game itself, and have the edits show up in reports.

Lead dev's sketch:
- Turned on from the terminal ('edit') after task 45. Text and elements light up under the pointer.
- Click a text to rewrite it in place. It shows at once and survives a reload.
- Click anything else, or hold a key, to pin a note to it, such as 'smaller' or 'closer to the bar'.
- Edits never touch the code. They are a list of old text, new text, notes and where each was, sent as one report with a screenshot. The lead dev applies them at the source and clears them.
- Numbers in a text are locked chips, because they come from the skill: only the words around them change.
- Tooltips have to stay open while they are edited.
<!-- SECTION:DESCRIPTION:END -->
