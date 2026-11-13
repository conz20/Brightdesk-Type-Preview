# ADR 0001: Use live local text rendering for the first preview path

- **Status:** Accepted for the first implementation milestone
- **Date:** 2026-11-08

## Context

The first Brightdesk Type Preview milestone needs to let products preview an approved local font, style, weight and variable axes. A generated raster/vector pipeline would add file-generation, cache, font-parser and platform-packaging concerns before a real use case has been demonstrated. It could also introduce avoidable native dependencies.

## Decision

The first milestone provides a renderer-neutral, validated preview model. The existing Electron renderer applies the returned CSS settings to local text using the installed/bundled font file. Type Preview itself does not start a server, create remote URLs, rasterize specimens, write preview files or depend on Brightdesk-Engine / Brightdesk-Services.

A generated-image adapter may be considered later only when a concrete product workflow requires persistent thumbnails, export or gallery performance. Any such change requires a separate decision, resource limits and tests.

## Consequences

- The first path is local and has no new runtime dependencies.
- The same face-selection and axis-validation contract can be shared across all ten products.
- The platform renderer may produce small visual differences; cross-platform rendering tests remain a later acceptance gate.
- This ADR does not claim that product UI integration or actual on-screen previews are complete.
