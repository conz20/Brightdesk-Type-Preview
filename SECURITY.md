# Brightdesk Security Policy

**Repository:** Brightdesk-Type-Preview  
**Execution model:** Local and offline first; the only internet use is a font a customer chooses from the Brightdesk-Fonts catalogue  
**Owner model:** Owner-controlled; repository access requires explicit approval for this repository and task.

## Supported versions

The Brightdesk 0.1.0 release is in preparation. Security fixes are assessed against the default `main` branch and the exact affected commit. Preview tooling must remain compatible with the approved local runtime.

## Reporting a vulnerability

Do not publish vulnerability details, exploit steps, credentials, private data or unreleased security information in public issues, pull requests, discussions or commits.

- **Public repositories:** Use GitHub's **Security → Report a vulnerability** option only when it is visible and enabled. A `SECURITY.md` file alone does not enable private vulnerability reporting.
- **If private reporting is unavailable:** Request a private reporting route without technical details, exploit code, secrets or sensitive material.
- **Private repositories:** Use an owner-approved private channel. Do not copy local files, private fonts or user data to an unapproved external service.

No bug bounty or fixed response-time commitment is offered. Use synthetic examples and never attach personal information, tokens, signing keys or recovery codes.

## Scope and local-preview safety

This policy covers preview rendering, font loading, file parsing, local assets, browser/window boundaries, dependencies and test fixtures.

- Keep Type Preview local-first. Its only internet use is a font a customer picks or downloads from an address in the Brightdesk-Fonts catalogue, checked by size and SHA-256. Do not add hosted previews, remote APIs, analytics, telemetry, uploads or background network requests.
- Treat fonts, documents and imported preview files as untrusted input.
- Validate file types, sizes, encoding, paths and embedded references.
- Do not execute embedded scripts or external content from previewed files.
- Preserve local user data and avoid writing changes to source files without explicit user action.

## Response and handling

- Treat reports as confidential and share details only with people explicitly approved by the project owner.
- Preserve the minimum non-sensitive evidence needed to reproduce the issue.
- Revoke or rotate exposed credentials; removing them from a later commit is not sufficient.
- Record the affected parser, renderer, file type, fix commit and verification.
- Coordinate public disclosure only after the issue and fix have been assessed.

## Repository access

A report, issue, pull request, fork or contribution does not grant repository access. CODEOWNERS requests review but does not enforce it unless a matching branch rule requires code-owner approval.

## Release security

Previews of bundled, downloaded and installed fonts must work offline in all supported packages. Do not claim file-format safety or successful security isolation without tests for the exact parser and preview path.
