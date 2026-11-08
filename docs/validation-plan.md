# Brightdesk Type Preview — Validation Plan

**Status:** Planned gates. None of these implementation checks have run because the generator is not implemented yet.

## Repository and policy checks

- [ ] Repository remains private.
- [ ] No customer-facing network calls, remote font APIs, telemetry or cloud dependencies are introduced.
- [ ] No listening network server or dependency on Brightdesk-Services exists.
- [ ] No new customer product or account/profile feature is introduced.
- [ ] Node.js 24.22.2 is pinned and verified before runtime acceptance.
- [ ] Every bundled font has a reviewed source and exact licence/redistribution record.

## Contract and input tests

- [ ] Valid local font identifier resolves to the expected font metadata and file.
- [ ] Missing, revoked or unlicensed font entries fail safely.
- [ ] Missing font, unsupported format and malformed font produce typed errors.
- [ ] Unsupported style/weight/axis requests report a fallback or warning accurately.
- [ ] Empty, long and Unicode specimen text are handled safely.
- [ ] Complex scripts and missing glyphs are tested before coverage is claimed.
- [ ] File size, memory and processing limits are enforced before expensive parsing/rendering.
- [ ] Cancellation and repeated requests do not leave partial cache files.

## Cache tests (only if caching is implemented)

- [ ] Cache key changes when font content, renderer/API version or output settings change.
- [ ] Corrupted, incomplete and oversized cache entries are rejected.
- [ ] Cache misses recover through regeneration or no-cache rendering.
- [ ] Cache limits and expiry work; cleanup touches only Type Preview-owned files.
- [ ] Sample text is not written to logs or plain cache metadata.

## Cross-platform and accessibility checks

- [ ] Windows, macOS and Linux use the same public contract.
- [ ] Rendering differences are documented and do not silently alter font identity.
- [ ] Keyboard operation and screen-reader labels are verified in shared controls.
- [ ] High contrast, readable scaling and reduced-motion behaviour are preserved.
- [ ] Tests include multiple weights, italics, variable axes and multilingual specimens where supported.

## Integration gate

- [ ] One product consumes the API through a narrow adapter.
- [ ] Consumer contract tests pass before expanding to other products.
- [ ] No product owns a competing copy of the preview engine.
- [ ] Full tests run on the exact reviewed commit with Node.js 24.22.2.
- [ ] Native builds are required only if the chosen renderer introduces native code, and must be verified on the supported platforms.

## Evidence language

A design document is not implementation evidence. Report each check as **passed**, **failed**, **pending**, **blocked**, **not available** or **not tested**. Do not claim cross-platform, offline, visual or accessibility support until the corresponding tests have actually run.
