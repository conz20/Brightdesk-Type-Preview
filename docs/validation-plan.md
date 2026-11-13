# Brightdesk Type Preview — Validation Plan

**Status:** Acceptance checklist updated 13 November 2026. The implementation exists, but the evidence below distinguishes historical local results from exact-commit CI. No test result is assumed to apply to a later commit.

## Recorded evidence and current gaps

The following results were recorded in the repository's PR #2 description. They are historical local results, not a current exact-main verification:

| Area | Recorded result | Current limitation |
| --- | --- | --- |
| JavaScript contract suite | 40 tests passed on an owner Mac with Node.js 24.22.2 | The latest source head has not been re-run under this exact environment in GitHub Actions |
| macOS Core Text | Release build and three live native acceptance tests passed on an owner Mac | This is not a new exact-merge-commit run |
| Linux Fontconfig | Release build and three live collector integration tests passed on Debian GNU/Linux 13 with Fontconfig 2.15.0 | Focused native tests used Node.js 22.16.0; full `npm run verify` under Node.js 24.22.2 remains pending |
| Windows DirectWrite | Native source and integration test harness are present | Windows SDK build and live runtime acceptance have not been performed |
| GitHub Actions | A private self-hosted macOS ARM64 quality workflow is defined with read-only contents permission and Node.js 24.22.2 | No successful exact-source-head run/status was visible before integration; check the new `main` commit's run separately |
| Product integration | Renderer-neutral API and native collectors are implemented | Product UI, helper packaging, visual checks, accessibility and cross-platform rendering parity remain outstanding |

A successful historical run is not evidence for a later commit. Record the exact commit SHA, Node.js version, operating system, command and result for every new acceptance run.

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
