---
description: Build and coordinate a stack-aware engineering team after plan approval
---

# Engineering Team Workflow

1. Read `.talos/state.yaml`, the approved artifacts, registry, stack profiles, and team policy.
2. Staff only roles with an approved deliverable.
3. Select exactly one primary skill per required exclusive stack group; add companions only for explicit signals.
4. Produce bounded assignments with criteria, dependencies, scopes, tools, budgets, and reviewers.
5. Validate gates, reviewer separation, cycles, conflicts, and terminal capability evidence.
6. Execute independent assignments concurrently only when write scopes are disjoint; otherwise serialize.
7. Accept compact handoffs only after contract validation.
8. Run independent QA and security review.
9. Stop for material scope, destructive/sensitive actions, Critical/High findings, or release approval.

Specialists must not recursively delegate. Unknown native-agent support uses sequential execution.
