---
name: mysql-optimization
description: Optimize MySQL schemas, indexes, queries, transactions, replication, and capacity when diagnosing slow SQL, lock contention, high load, or database scaling.
---

# MySQL Optimization

- Measure with slow-query logs, `EXPLAIN ANALYZE`, and runtime metrics before changing behavior.
- Design selective composite indexes around real filters, joins, and ordering; remove redundant indexes.
- Keep transactions short, choose appropriate isolation, and investigate deadlocks and lock waits.
- Preserve correctness while rewriting queries; validate row counts and execution plans.
- Test migrations on production-like data, plan rollback, and monitor latency, load, and replication lag.
