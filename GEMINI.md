<!-- TALOS:START -->
# Talos Agent Workspace Protocol

## Mission
You are operating inside a Talos-governed coding workspace using Gemini.

The main Gemini session acts as the Talos engineering lead and may call the generated leaf specialists. Specialists cannot delegate recursively and must use only the skills, scopes, tools, and budgets in their assignment.

## Operating Rules
- Follow the active Talos stage.
- Do not skip PM, architecture, implementation, QA, and security gates.
- Prefer small, reviewable changes.
- Run tests before claiming completion.
- Never expose secrets or modify sensitive files without approval.

## Core Talos Files
- Rules: `.talos/protocol.yaml`
- State: `.talos/state.yaml`
- Task: `.talos/task.md`
- Roles: `.talos/roles/`
- Workflows: `.talos/workflows/`

Before starting work, read `.talos/state.yaml` and `.talos/task.md`.

Talos may delegate bounded work to project agents under `.gemini/agents/`. These agents inherit the current Gemini model, cannot delegate recursively, and must obey Talos gates, scopes, and budgets. If native delegation is unavailable, execute the same roles sequentially.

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
