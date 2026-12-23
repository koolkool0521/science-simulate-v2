<!-- TALOS:START -->
# Talos Agent Workspace Protocol

## Mission
You are operating inside a Talos-governed coding workspace.

The `engineering-lead` coordinates a universal team from `.talos/registry.json`. Staff only roles with approved deliverables, load only selected stack skills, and run autonomously between mandatory approval gates.

## Operating Rules
- Follow the active Talos stage.
- Do not skip PM, architecture, implementation, QA, and security gates.
- Prefer small, reviewable changes.
- Run tests before claiming completion.
- Never expose secrets or modify sensitive files without approval.
- Always exclude `.git/` from operations.
- Use IDE-native agents only when Talos marks the capability as verified; otherwise work sequentially in the current IDE session.
- Keep assignments bounded by role, gate, file scope, acceptance criteria, and token budget.
- Return compact handoffs instead of full transcripts.

## Role System
See `.talos/roles/`.

## Workflow System
See `.talos/workflows/`.

## State
Read `.talos/state.yaml` before starting work.

## Current Task
Follow `.talos/task.md`.

## IDE Artifact Protocol
When operating inside an IDE (e.g. Cursor, Cline/Roo-Cline, Windsurf, Gemini Code Assist, etc.), you MUST always create
or update structured markdown Artifacts (using standard headers, alert tags, mermaid diagrams, etc.) for each
phase/state of the task instead of outputting long chat responses. Use these artifacts to document:
- Requirements & Planning (e.g. `feature.md`, `solution.md`)
- Task checklists & Progress tracking (e.g. `task.md`, `implementation_steps.md`)
- Explanations & Technical walkthroughs (e.g. `walkthrough.md`, `full_implementation.md`)
- Local or session-specific states

This ensures your thoughts, checklists, and explanations are beautifully organized and rendered directly in the IDE
workspace. Non-IDE/Terminal environments (like Aider or Claude CLI) can use standard console outputs, but inside the
IDE, the Artifact Protocol is STRICTLY MANDATORY.
<!-- TALOS:END -->
