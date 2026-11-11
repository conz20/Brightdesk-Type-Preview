# Brightdesk Type Preview

Shared, local-first typography preview generation for the ten Brightdesk products.

> **Status:** Architecture foundation in review. This repository does not yet contain an executable preview generator or a published package.

## Purpose

Provide one consistent way for Brightdesk products to preview approved fonts, type styles, weights and sample text. The same font and preview settings should produce consistent results across Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace.

## Permanent customer requirements

- Previewing fonts must work offline using fonts and metadata already installed or bundled through official Brightdesk distribution.
- Customer products must not call an online preview server, hosted rendering service, third-party font API or remote font catalogue.
- Do not add accounts, sign-in, profiles, subscriptions, telemetry, analytics, advertising, cloud storage or collaboration.
- Never upload sample text, document content, font files or preview output to a remote service.
- The only permitted customer-facing internet activity remains checking, downloading and installing official Brightdesk Suite and individual-product updates.
- Do not inspect, rewrite or migrate customer documents to generate previews.
- Keep preview generation bounded and safe when handling malformed or unsupported font files.

## Responsibilities

- Define a small, versioned preview request and result contract shared by all ten products.
- Resolve fonts through approved local Brightdesk font metadata and local installed-font sources.
- Generate live or rendered specimens for family, style, weight, size, sample text and supported variable-font axes.
- Support side-by-side comparisons and useful fallback information.
- Keep preview generation deterministic where the platform renderer permits it, and document unavoidable platform differences.
- Use a bounded local cache only where it improves responsiveness; cached previews must be regenerable and must never leave the device.
- Provide tests for validation, resource limits, fallback behaviour and cross-platform compatibility.

## Repository boundaries

| Repository | Owns |
| --- | --- |
| [Brightdesk-Fonts](https://github.com/connormolloy12/Brightdesk-Fonts) | Approved font catalogue, font assets, source provenance and authoritative licence records |
| **Brightdesk-Type-Preview** | Preview contracts, local font resolution adapters, preview generation and preview-specific tests |
| [Brightdesk-Design-System](https://github.com/connormolloy12/Brightdesk-Design-System) | Shared visual controls and typography-preview UI components |
| [Brightdesk-Engine](https://github.com/connormolloy12/Brightdesk-Engine) | Native rendering or performance primitives only when measurement proves they are needed |
| Product repositories | Product-specific placement and workflows; no separate competing preview engine |
| [Brightdesk-Services](https://github.com/connormolloy12/Brightdesk-Services) | Optional owner-operated infrastructure; never a customer runtime dependency for previews |

Do not create circular dependencies. Type Preview must not become a font-file distributor or replace the authoritative catalogue in Brightdesk-Fonts.

## Non-goals

- No public or hosted font-preview website or customer-facing network service.
- No local network listener, cloud renderer or Brightdesk-Services dependency.
- No new customer product and no AI/model-based font selection.
- No copying source code, artwork, brand assets or proprietary implementation from external reference projects.
- No bundling or redistributing a font until its exact licence and redistribution permissions have been verified.

## Licensing and source safety

A font being free to download does not prove that it can be redistributed or embedded. Every bundled font must have a reviewed source, author, version, exact licence text and recorded redistribution/embedding permissions. Unverified fonts may be evaluated locally but must not be shipped in a Brightdesk package.

External projects may inform feature research only. Brightdesk must use original code, names, artwork and interface design.

## Toolchain and compatibility

Follow the Brightdesk toolchain requirement of Node.js **24.22.2**. Preserve Windows, macOS and Linux support. Rust may be considered for a measured native requirement, but do not introduce a native dependency where a small existing implementation is sufficient.

## Current implementation state

This branch establishes the repository's ownership boundaries, offline rules and architecture/validation plan. It does **not** claim that preview generation, font parsing, caching, visual rendering or platform integration has been implemented or tested.

See [docs/architecture.md](docs/architecture.md) and [docs/validation-plan.md](docs/validation-plan.md) before implementation work begins.
