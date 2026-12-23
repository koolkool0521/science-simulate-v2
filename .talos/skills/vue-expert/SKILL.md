---
name: vue-expert
description: Implements and reviews Vue 3 applications, Composition API components, composables, Pinia stores, Vue Router routes, forms, reactivity, TypeScript, performance, and Vue tests. Use for Vue, SFC, Nuxt client UI, or .vue work.
---

# Vue Expert

- Follow the repository's Vue and TypeScript conventions.
- Prefer `<script setup>`, typed props and emits, composables for reusable behavior, and computed values over duplicated state.
- Keep server state separate from local UI state; use Pinia only for genuinely shared client state.
- Handle loading, error, empty, and accessibility states. Avoid watchers when computed state suffices.
- Verify behavior with Vue Test Utils and the project's test runner; run type checks and linting.
