# 4. TypeScript, Lit and Vite

**Status:** accepted, 2026-12-30

**Context.** The sister projects WiFi Tree Card and Zigbee Tree Card use TypeScript in strict mode, Lit, Vite, Vitest, Playwright and Biome.

**Decision.** Use the same tools with the same settings. Lit stays the only runtime dependency. It is bundled, never loaded from a CDN, so the card works offline.

**Consequences.** Code, tests and experience can move between the projects. Lit updates only what changed and escapes text by default, so an update keeps focus and scroll position, and a name cannot run code. In return, a build step is needed.
