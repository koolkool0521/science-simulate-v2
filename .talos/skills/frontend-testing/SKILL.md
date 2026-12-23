---
name: frontend-testing
description: Plans, writes, repairs, and reviews frontend unit, component, integration, visual, accessibility, and end-to-end tests using Vitest, Jest, Testing Library, Cypress, or Playwright. Use for UI test coverage, flaky tests, mocks, or test strategy.
---

# Frontend Testing

- Test user-observable behavior and accessible queries; avoid assertions against framework internals.
- Cover happy, loading, error, empty, validation, permission, and keyboard paths proportionate to risk.
- Mock only external boundaries; use deterministic clocks, network fixtures, and stable data builders.
- Keep end-to-end tests focused on critical journeys and diagnose flakiness instead of adding retries blindly.
- Run the smallest relevant suite first, then required lint, type, and broader test gates.
