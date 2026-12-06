# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's
[private vulnerability reporting](https://github.com/markoto-app/flowreel/security/advisories/new),
never in a public issue. We aim to acknowledge a report within five working
days and to agree on a disclosure date with you.

## Supported versions

flowreel is pre-release (`0.x`). Only the latest published version gets fixes.

## Scope notes

- flowreel runs inside your test suite and your build: it executes your config
  file and your Playwright tests with your permissions.
- Recorded frames and manifests show whatever the browser showed. Masking
  (`mask`, `data-flowreel-mask`) and the address-bar query allowlist reduce what
  is captured; recording only fixture data remains your responsibility.
- flowreel sends nothing anywhere: no telemetry, no network calls of its own.
