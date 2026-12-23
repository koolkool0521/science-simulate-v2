---
name: frontend-state-management
description: Selects, designs, implements, and reviews frontend state using local component state, URL state, context, stores, reducers, Redux, Zustand, Pinia, NgRx, signals, and server-state caches. Use for shared state, cache, synchronization, or state architecture decisions.
---

# Frontend State Management

- Classify state as local UI, URL, form, server, or shared client state before choosing storage.
- Keep one authoritative owner; derive values instead of duplicating them and normalize complex shared collections.
- Use the framework's simplest native mechanism first and preserve existing project libraries.
- Make transitions explicit, selectors narrow, updates immutable where required, and persistence versioned.
- Test reducers or stores, synchronization, initialization, failure recovery, and stale-cache behavior.
