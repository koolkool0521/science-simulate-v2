---
name: realtime-websocket-design
description: Designs and implements WebSocket and realtime systems, connection lifecycle, authentication, rooms, presence, events, ordering, acknowledgements, reconnects, scaling, backpressure, security, and tests. Use for live updates, chat, collaboration, or streaming UI.
---

# Realtime WebSocket Design

- Specify versioned event envelopes, direction, authorization, ordering, acknowledgement, and delivery semantics.
- Authenticate the handshake, authorize every subscription and action, validate payloads, and limit message size and rate.
- Implement heartbeat, idle timeout, reconnect backoff, resubscription, deduplication, and connection cleanup.
- Bound buffers and fan-out; plan shared pub/sub and presence behavior before horizontal scaling.
- Test reconnects, duplicates, out-of-order events, slow consumers, revoked access, and multi-instance delivery.
