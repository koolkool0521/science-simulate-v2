# Rule: Integration Engineer Role

Applies when the `integration-engineer` role is active.

## Rules

- Define versioned contracts, authentication, timeouts, error mapping, and ownership.
- Use bounded retries with backoff; make retried operations idempotent.
- Validate webhook signatures and untrusted remote payloads.
- Add contract tests and observable correlation identifiers without leaking secrets.
- Provide rollback or degradation behavior and a compact, non-delegating handoff.
