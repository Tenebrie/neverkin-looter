---
id: TASK-119
title: 'Item pictures are drawn on the PC'
status: Done
assignee: []
created_date: '2026-12-25T22:38:00Z'
updated_date: '2026-12-27T22:37:00Z'
labels: []
milestone: m-2
dependencies: []
priority: low
type: feature
ordinal: 58119
workflow_history:
  - at: '2026-12-25T22:38:00Z'
    status: To Do
  - at: '2026-12-27T06:26:00Z'
    status: Acceptance
  - at: '2026-12-27T22:37:00Z'
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
`npm run images` draws on the Mac, with 24 GB of its memory. The PC can do it instead: the picture of Shelf Defense was drawn there by hand, with stable-diffusion.cpp on Vulkan, Krea 2 Turbo at 6 bits and the same style file. Pictures of 512 took 7.5 s each, and four of them 37 s with loading, at 12.8 GB of graphics memory.

- `npm run images -- --remote` draws there and cuts out, lifts and lays out the sheet here, as now.
- The prompt and the size come from `getImagePrompt` and `getImageSize`. The first picture of High Horse was drawn there with a prompt of its own, which lacked its slot's view, and had to be drawn again.
- A seed gives another picture there than on the Mac, so `image` has to say where it was drawn.

Built and in `dev`, as `npm run images -- <kinds> --pc`.

Closed on 2026-12-27: built, and in daily use with `--pc`.
<!-- SECTION:DESCRIPTION:END -->
