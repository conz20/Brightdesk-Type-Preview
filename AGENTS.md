# Brightdesk Type Preview contributor instructions

## Repository identity and portfolio scope

Shared local-first typography preview contracts and font-face resolution for the ten approved Brightdesk products. This is an internal engineering component, not an eleventh customer product.

The Brightdesk customer portfolio contains exactly these ten products: Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace. Brightdesk Office Suite is their shared desktop experience, not an additional product. Do not create new customer products or add Outlook, OneDrive, Teams or other unapproved products. Brightdesk-AI is separate private engineering tooling.

The shared written policy is the [Brightdesk Portfolio Charter](https://github.com/conz20/Brightdesk-suite/blob/main/docs/architecture/BRIGHTDESK_PORTFOLIO_CHARTER.md). Keep these repository instructions aligned with it.

## Approved toolchains and compatibility

Use exactly Node.js **26.14.0 LTS** wherever this repository uses Node.js for development, tests, scripts or CI, as `package.json`, `.node-version` and `.nvmrc` record. This repository does not itself depend on Electron, electron-builder or Rust; the applications that use it pin those.

Keep applicable manifests, lockfiles, runtime selector files, development containers, build scripts and CI workflows aligned. Do not add a runtime or build tool merely to make this repository match another repository.

Do not copy older-version code, examples or API instructions into a current implementation unchanged. Check the versions they target and port useful work to the approved APIs, updating code, configuration, lockfiles, tests and documentation together. Never mix incompatible major-version APIs or use an older runtime to force a test to pass. Do not change the approved baseline without explicit owner approval and a coordinated compatibility review.

## Customer and service boundaries

Brightdesk is free forever. Do not introduce subscriptions, trials, paid tiers, billing, customer accounts, sign-in, passwords, profiles, activation codes, serial numbers or licence servers.

Do not add telemetry, analytics, advertising, crash reporting, customer-content uploads, cloud storage, cloud synchronisation, hosted collaboration or remote processing of customer documents or text. Internet access in customer product runtimes is limited to official Brightdesk product updates, Brightdesk-controlled language resources, and free fonts a customer chooses from the Brightdesk-Fonts catalogue, as the offline-first contract in each product repository describes. Do not add third-party runtime dictionary downloads.

## Brand and third-party boundaries

Use original Brightdesk names, code, interface design, icons, SVGs, fonts and artwork. Microsoft is the primary product and workflow inspiration, not a source of copied code, logos, assets or distinctive trade dress. Adobe may be used only as a capability/workflow reference. Never install, bundle, depend on, integrate with or require an Adobe application or Adobe service. Do not imply Microsoft or Adobe affiliation.

## Development and verification

- Work on dedicated feature branches and use pull requests; do not commit routine changes directly to `main`.
- Read the README and relevant documentation before changing implementation or workflow behaviour.
- Add or update regression tests for behaviour changes where practical. Run focused checks and the full relevant test suite on the exact approved toolchain.
- Do not weaken tests, security checks, licence checks or accessibility checks to make a workflow pass.
- Keep implementation, tests, CI and documentation aligned. Update this repository's README when its implementation, status, commands, interfaces or verification claims change.
- Do not claim a check, build, integration, consumer adoption or platform is verified without exact evidence from the relevant commit and environment.
- Protect credentials, tokens, personal information and private reports from source files, logs and release artifacts.
- Do not publish releases, deploy production, change repository visibility or permissions, or enable paid services without explicit owner approval.

## Repository-specific requirements

## Typography contract boundaries

Keep this repository renderer-neutral and local-first. It defines shared contracts and font-face resolution; product UI integration, native helper packaging and visual/accessibility acceptance must be verified in each consuming product separately.

Everything bundled or downloaded must preview with no internet connection. A font that is not downloaded may load only when a customer picks it or asks for it, only from an address in the Brightdesk-Fonts catalogue, and only after its size and SHA-256 are checked; no other network service or remote font is allowed. Keep exact face, style, weight and axis metadata intact; do not silently substitute an unrelated face or invent font availability. A merged shared contract does not prove that each product has integrated it.
