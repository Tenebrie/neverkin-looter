# Writing instructions for the models in this project

What helps and what harms the text that instructs a model here: `CLAUDE.md`, agent files, memory, `docs/decisions.md`, the board's tasks and the briefs given to subagents. Not the game's code or its design notes. The housekeeper audits against this, and briefs follow it.

The orchestrator and the agents are Claude 5 models. Sources: Anthropic's prompting guide and its Opus 5 and 5.5 pages (platform.claude.com, "prompt-engineering"), "Effective context engineering for AI agents" (anthropic.com/engineering), the skills best-practices page, and the Claude Code best-practices and memory pages (code.claude.com/docs).

## General practice

**Attention is finite.** Every line loaded is read on every task, relevant or not, and recall falls as context grows. Aim for the smallest set of high-signal text that gets the outcome. Minimal is not the same as short: give what the reader cannot find or infer. CLAUDE.md works best under about 200 lines. Task-specific procedures belong in skills or docs loaded when needed. Do not document what the reader can find in the code.

**Altitude.** Pitch a rule between brittle and vague: a heuristic the model can apply to cases nobody listed, not if-then lists of edge cases, and not a vague wish that assumes shared context. Be exact where a step is fragile (commands, formats) and leave room where the work is open (prose).

**Give the reason.** A rule with its purpose generalises correctly; a bare rule is applied literally and too widely. Scope a rule to its trigger, so it does not fire on unrelated work.

**Say what to do.** Describe the wanted behaviour. A prohibition needs a named alternative. Use one sparingly, for a behaviour that positive wording failed to stop, and name the behaviour rather than listing its instances.

**Examples are copied.** Models follow examples closely: a few varied, canonical ones steer style better than description, and a single or repeated example becomes a template. A concrete detail inside a rule or brief (an object, a place, a phrase) turns up in the output.

**Plain weight.** Current models follow instructions precisely and literally. Capitals, "MUST", "NEVER" and "most important" make a rule over-apply. If a rule keeps being missed, the fix is enforcement (a lint check, a tool, a hook) or a shorter file, not louder wording.

**One home per rule.** When two instructions contradict, the model picks one arbitrarily. A rule stated in several places drifts. Keep each rule in one place, with pointers elsewhere, and prune outdated text.

**Nothing that goes stale.** Dates, "currently", "now", the history of a rule and who asked for it belong in git, not in an instruction. One term for one thing throughout.

**Style follows style.** A prompt's own form leaks into the output: a prompt full of lists and headers gets lists and headers back. Prompts for prose should read like prose.

**Opus 5.5 specifics:**

- Replies and documents run long by default. Ask for brevity plainly ("stop when the thought is finished; do not pad"). Lowering effort does not shorten the visible text.
- It checks its own work unprompted, so "double-check" and "think carefully" lines only add cost.
- It reads requests literally. A filter like "only report serious issues" makes a reviewer report less: ask for everything and rank it.
- It delegates readily. A brief should say what not to hand off.

**Agents and briefs.** A subagent starts with `CLAUDE.md`, the memory index and some of the user's recent messages, but none of the orchestrator's replies, findings or decisions: the brief carries those, and need not repeat the rules. State the goal, the scope, what is already settled and what "done" looks like. With a mockup, say what it settles, usually the layout and behaviour, and that the look comes from what is already there: a mockup given without that is built as it is. Restrict tools to enforce a role (a reviewer that cannot edit). Ask for a short report, and for what it looked up, so over-exploration shows. A reviewer asked to find problems will always find something, so its findings are input, not rules.

**Memory.** Store a fact only if it cannot be found in the repo and would be needed in every session. One fact per note; the index matches the files. Memory is context, not enforcement.

## What this project has shown

- **Graded rules work.** `CLAUDE.md` sorts its rules into must, should and may, and says what to do rather than what to avoid.
- **Hard rules hold best as checks.** The boundaries between sim, content, net, server and client hold because lint enforces them, and accepted features hold because the unit and game tests do.
- **Restating someone's thinking is not the work.** Notes that only repeat what the user said read flat, and so did the work around them. A note says what was decided, and what is still open.
