---
name: background-job-design
description: Designs and implements queues, workers, schedulers, retries, idempotency, deduplication, dead-letter handling, leases, backpressure, observability, and recovery. Use for async processing, cron jobs, event consumers, or long-running work.
---

# Background Job Design

- Define job schema, ownership, delivery semantics, ordering needs, deadlines, and capacity assumptions.
- Make handlers idempotent and transactional at side-effect boundaries; version payloads compatibly.
- Use bounded exponential backoff with jitter, explicit retryability, attempt limits, and dead-letter recovery.
- Enforce concurrency, rate, timeout, cancellation, and backpressure limits; design safe deployment shutdown.
- Monitor queue age, throughput, failures, retries, and poison jobs; test duplication, crash, and partial-failure paths.
