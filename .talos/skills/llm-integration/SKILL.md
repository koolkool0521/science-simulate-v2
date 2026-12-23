---
name: llm-integration
description: Integrate large language models when building prompts, structured outputs, tool calling, retrieval, agents, model routing, token controls, or resilient AI application flows.
---

# LLM Integration

- Define the task, acceptance criteria, threat model, latency target, and cost budget first.
- Prefer constrained structured outputs and validate every model-produced argument before use.
- Keep trusted instructions separate from untrusted content; defend tools and retrieval against injection.
- Minimize context, redact sensitive data, bound retries and tool loops, and provide safe fallbacks.
- Version prompts and model settings; trace requests without logging secrets or unnecessary personal data.
- Evaluate representative and adversarial cases before release and after material changes.
