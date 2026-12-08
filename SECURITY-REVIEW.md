# Dependency Security Review

Date: 2026-12-03

## Scope and result

This report records the post-remediation dependency audit for the Saawariya monorepo. The preserved Stage 3A baseline contained 37 root findings (2 critical, 14 high, 18 moderate, 3 low), including vulnerable API dependencies and the Storefront Socket.IO client chain. Current audit results are:

| Audit | Critical | High | Moderate | Low |
|---|---:|---:|---:|---:|
| Root | 0 | 3 | 0 | 0 |
| API | 0 | 0 | 0 | 0 |
| API production (`--omit=dev`) | 0 | 0 | 0 | 0 |
| Storefront | 0 | 3 | 0 | 0 |
| Storefront production (`--omit=dev`) | 0 | 3 | 0 | 0 |

The three remaining package findings are aliases/aggregate reports for one underlying advisory, GHSA-37g9-w4hg-h9qr. No other advisories were reported by the final audits.

## Remaining finding

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟠 HIGH | [`package-lock.json`](./package-lock.json) | 10797-10798 | GHSA-37g9-w4hg-h9qr: `ws@8.21.3` memory-exhaustion DoS via unbounded automatic pong responses. Storefront path: `socket.io-client@4.8.4` → `engine.io-client@6.6.8` → `ws@8.21.3`. | 9/10 |

The direct dependency is Storefront `socket.io-client@4.8.4` ([`apps/storefront/package.json`](./apps/storefront/package.json#L17)). `engine.io-client` and `ws` are transitive production dependencies. Npm reports `engine.io-client`, `socket.io-client`, and `ws` separately, but they all trace to this same `ws` advisory.

### Runtime reachability

The only Storefront source import is in [`apps/storefront/app/admin/page.tsx`](./apps/storefront/app/admin/page.tsx#L5). That file is a Client Component; it creates the Socket.IO connection in a browser effect after retrieving the admin token ([lines 51-55](./apps/storefront/app/admin/page.tsx#L51)). It configures browser WebSocket and HTTP polling transports. No Storefront Server Component, route handler, server action, SSR path, or build-time code was found importing or invoking the client. The vulnerable Node `ws` implementation is therefore not currently reachable through the deployed browser connection path; the production dependency audit still reports it and it remains unresolved.

### Remediation constraint

Current registry metadata reports `socket.io-client@4.8.4` as latest and `engine.io-client@6.6.8` as latest; the latter still declares `ws: ~8.21.0`, which excludes patched `ws@8.23.0+`. No compatible upstream release was available during this review. A forced override would violate that declared range and can leave npm's dependency tree invalid, so it was not applied. The earlier ineffective `engine.io-client` override was removed.

## Remediations reflected in the current tree

- API Nest runtime packages are aligned at `12.6.3`; `@nestjs/config` is `12.1.1`, `@nestjs/jwt` is `12.0.5`, and `bcrypt` is `6.0.0`. This removed the previous Nest/Express, body-parser, Multer, lodash, and bcrypt/tar findings. The API audit now reports zero vulnerabilities.
- API Socket.IO server resolutions remain `socket.io@4.8.4`, `engine.io@6.6.13`, `socket.io-adapter@2.5.9`, and `ws@8.23.1`.
- Storefront ESLint TypeScript packages are `8.74.0`; its `typescript-estree` minimatch resolution is `11.0.10`. The previously reported moderate ESLint/minimatch findings are no longer present.
- The approved parent-scoped PostCSS override remains `next@^15.5.29` → `postcss@8.5.31` in [`package.json`](./package.json). `npm ls next postcss` still reports the previously accepted `ELSPROBLEMS` because Next.js declares PostCSS `8.4.31` exactly; the override and resolved patched PostCSS version were preserved.
- The original Stage 3A audit reported critical `cross-spawn` and `tar` findings, plus high findings including `follow-redirects`, `body-parser`, `multer`, `lodash`, and the Socket.IO client chain. These packages no longer appear as findings in the final audits, except for the Storefront `ws` chain described above.

## Validation

| Check | Result |
|---|---|
| Root/API/Storefront audits, including production-only audits | API: 0 findings; Storefront/root: the same 3 high package entries for the single `ws` advisory |
| `npm ls ws engine.io engine.io-client socket.io socket.io-client socket.io-adapter` | API `ws@8.23.1`; Storefront `ws@8.21.3` remains |
| `npm ls next postcss` | `postcss@8.5.31` confirmed; intentional exact-range `ELSPROBLEMS` remains |
| `npm ci --dry-run` | Passed; emitted Node engine warnings described below |
| API TypeScript typecheck and production build | Passed |
| API ESLint | Not passed: the API workspace has no ESLint configuration file |
| Storefront TypeScript typecheck and production build | Passed; all 21 routes generated |
| Storefront lint | Passed; Next.js reports that `next lint` is deprecated |
| Mocked API payment, cart, and R2 tests | 44 passed, 0 failed |
| Database-writing cart analytics test | Not run |

The Nest CLI dependency tree emits `EBADENGINE` warnings: Angular Devkit 22 and `@nestjs/schematics@12.0.17` require Node `^22.22.3 || ^24.15.0 || >=26`, while this environment is Node `24.14.0`. API build and tests passed under the current runtime, but this engine mismatch remains a compatibility risk.

## Files and operational impact

Dependency manifests/lockfile and API compatibility types/configuration were changed during remediation: [`package.json`](./package.json), [`apps/api/package.json`](./apps/api/package.json), [`package-lock.json`](./package-lock.json), [`apps/api/src/auth/auth.module.ts`](./apps/api/src/auth/auth.module.ts), [`apps/api/src/main.ts`](./apps/api/src/main.ts), and [`apps/api/tsconfig.json`](./apps/api/tsconfig.json). [`apps/storefront/package.json`](./apps/storefront/package.json) and Storefront source were not changed.

No database records, environment files, payment services, external integrations, or running services were changed or used for these checks.

## Follow-up

Recheck the Storefront Socket.IO dependency chain when upstream publishes an `engine.io-client` release whose declared `ws` range includes a patched `8.23.0+` version. This workspace is not a Git repository, so this report could not be committed.
