---
name: redis-design
description: Design Redis caching, sessions, queues, rate limits, locks, and data structures when selecting keys, TTLs, eviction, persistence, clustering, or failure behavior.
---

# Redis Design

- Define the access pattern, consistency requirement, ownership, and failure mode before choosing a structure.
- Namespace keys, bound cardinality, set intentional TTLs, and prevent cache stampedes.
- Treat distributed locks carefully: use unique tokens, expirations, and ownership-safe release.
- Select eviction and persistence policies from durability and memory requirements.
- Measure hit rate, memory fragmentation, hot keys, latency, and replication health; test failover.
