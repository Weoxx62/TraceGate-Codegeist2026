# TraceGate

[![TraceGate CI](https://github.com/Weoxx62/TraceGate-Codegeist2026/actions/workflows/ci.yml/badge.svg)](https://github.com/Weoxx62/TraceGate-Codegeist2026/actions/workflows/ci.yml)
[![Demo Video](https://img.shields.io/badge/YouTube-4m06s%20Demo%20Video-FF0000.svg)](https://youtu.be/383gfzz_ExE)
[![Live Studio Demo](https://img.shields.io/badge/Live%20Demo-0--Login%20Interactive-10B981.svg)](https://weoxx62.github.io/TraceGate-Codegeist2026/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](./LICENSE)
[![Runs on Atlassian](https://img.shields.io/badge/Atlassian%20Forge-Runs%20on%20Atlassian-0052CC.svg)](https://developer.atlassian.com/platform/forge/)

> **Deterministic regulatory traceability, cryptographic specification drift detection, and two-phase execution governance on Atlassian Forge & MCP.**

**Codegeist 2026** · Category: **Apps for Specialized Industries** · Bonus Track: **Best app with Atlassian MCP**

---

## Visual Overview

![TraceGate Compliance Studio — 5-Stage Evidence Lineage, SHA-256 Drift & Inline Token Diff](./docs/screenshots/01-studio-dark-drift.png)

| Certified `ALLOW` (Light Paper Mode) | Atlassian MCP (`rovo:mcp`) & Rovo Auditor | Printable Compliance Certificate |
| :---: | :---: | :---: |
| ![Certified Allow State](./docs/screenshots/02-studio-certified-light.png) | ![MCP Explorer & Rovo Agent](./docs/screenshots/05-mcp-explorer.png) | ![Regulatory Compliance Certificate](./docs/screenshots/06-compliance-certificate.png) |

---

## The Problem

In regulated engineering (**MedTech IEC 62304 / ISO 13485**, **FinTech DORA**, **Automotive ISO 26262**), teams track requirements, FMEA hazards, and verification tests in **Jira** while authoring safety specifications in **Confluence**.

When an engineer updates a safety threshold in a Confluence SOP (for example, changing `Max Single Bolus Limit: 10U` to `15U`), downstream Jira verification tests stay green (`PASSED`). Native Jira issue links have no content awareness, and probabilistic LLM summaries cannot be relied upon as audit proof. Worse, AI coding agents connected via MCP can inspect outdated green statuses and advance a release ticket without realizing the underlying specification drifted after QA sign-off.

---

## How TraceGate Works

TraceGate turns all six Atlassian context pillars (**Knowledge, Work, Risk/Assets, People, Communication, Code**) into a **100% deterministic, zero-external-LLM** execution gate built natively on Atlassian Forge:

```mermaid
flowchart LR
    C[Confluence SOP<br/>ADF / HTML Normalizer] -->|SHA-256 Clause Hash| G[Traceability DAG<br/>Forge SQL + BFS]
    J[Jira Requirements,<br/>FMEA & Tests] -->|Live REST v3 Sync| G
    G -->|5 Policy Predicates| P[Policy Engine<br/>ALLOW / NEEDS_REVIEW / BLOCK]
    P -->|Phase 1 Evaluate| M[rovo:mcp + rovo:agent<br/>+ Custom UI Cockpit]
    M -->|Phase 2 Commit<br/>Re-verify Fingerprint| V[Jira Transition &<br/>Workflow Validator]
    V -->|SHA-256 Hash Chain| L[Tamper-Evident<br/>Audit Ledger]
```

### Key Capabilities

1. **Semantic ADF / Storage Normalization & SHA-256 Drift Detection (`src/core/normalizer.ts`)**
   - Strips cosmetic whitespace, markdown formatting, and trailing punctuation so typo/layout edits produce **zero false positives**.
   - Preserves clause tags (`[CLAUSE-BOLUS-01]`), numbers, units (`10U`, `15U`, `1200ms`), and extracts exact `ClauseDiff` records.
2. **Transitive BFS Blast Radius & FMEA Risk Scoring (`src/core/graphEngine.ts`)**
   - Propagates upstream specification drift and temporal staleness across `SPEC -> REQUIREMENT / HAZARD_FMEA -> VERIFICATION_TEST -> FIRMWARE_ARTIFACT -> RELEASE_GATE` with cycle detection and hop-attenuated FMEA Risk Priority Number (RPN) exposure.
3. **5 Deterministic Policy Predicates & Segregation of Duties (`src/core/policyEngine.ts`)**
   - Enforces `HASH_DRIFT_CHECK`, `SUSPECT_LINK_PROPAGATION`, `TRACEABILITY_COMPLETENESS`, `TEMPORAL_FRESHNESS`, and `SEGREGATION_OF_DUTIES` (blocks any spec modifier from self-approving QA certification).
4. **Two-Phase Commit Gate & `jira:workflowValidator` (`src/core/commitGate.ts`)**
   - Phase 1 (`evaluate-release-gate`) returns a canonical SHA-256 `evidenceFingerprint`.
   - Phase 2 (`commit-governed-release`) atomically re-reads live Atlassian evidence immediately prior to transitioning the Jira release issue and aborts (`COMMIT_REJECTED_EVIDENCE_CHANGED`) if any upstream artifact mutated in between.
5. **Hash-Chained Audit Ledger (`src/core/auditLedger.ts`)**
   - Every drift event, SoD violation block, MCP tool invocation, QA co-signature, and release commit is sealed with `SHA256(prevHash | timestamp | canonicalPayload)` in Forge SQL (MySQL/TiDB) with KVS fallback.
6. **Atlassian MCP (`rovo:mcp`) + `rovo:skill` + Native `rovo:agent`**
   - Exposes 4 deterministic tools (`evaluate-release-gate`, `inspect-evidence-diff`, `commit-governed-release`, `create-remediation-tasks`) to external MCP clients (`skills/tracegate-mcp/SKILL.md`), to the built-in **TraceGate Compliance Auditor** Rovo agent (`rovo:skill`), and to an **In-App MCP Simulator** requiring zero admin setup.
7. **Three Switchable Specialized Industry Baselines (`src/core/demoDataset.ts`)**
   - **MedTech (IEC 62304 / FDA)**: CardioPulse Gen-4 Insulin Pump v2.4 (`10U -> 15U` bolus ceiling drift).
   - **FinTech (EU DORA)**: EuroClear InstantSEPA Settlement Core v5.1 (`EUR 10000 -> EUR 50000` AML circuit-breaker drift).
   - **Automotive (ISO 26262 ASIL-D)**: DriveShield ADAS Emergency Braking v3.2 (`<= 45ms -> <= 85ms` braking latency drift).

---

## Project Structure

- `src/core/` — Pure TypeScript deterministic engine (key-aligned + LCS semantic normalizer, RFC 6234 SHA-256, graph BFS & status reconciliation, 5 policy predicates, hash-chained audit ledger, two-phase commit, Markdown & printable HTML certificate generator, and 3 regulated industry baselines)
- `src/backend/` — Forge resolver with strict boundary validation, `@forge/sql` (batched + O(1) incremental ledger append) & `@forge/kvs` persistence, Jira REST v3 & Confluence REST v2 adapters, `rovo:mcp` / `rovo:agent` action handlers, workflow validator, and Confluence/Jira event triggers
- `static/ui/` — React 19 + Vite Custom UI Compliance Studio (`jira:globalPage`), Jira Issue Panel (`jira:issuePanel`), Confluence Content Byline (`confluence:contentBylineItem`), `Ctrl+K` Command Palette, and Compliance Certificate Modal with 0-login browser preview fallback
- `skills/tracegate-mcp/SKILL.md` — Open-source agent skill (`rovo:skill`) for Claude Code, Cursor, Codex, and Rovo Studio
- `tests/` — 22 automated Vitest unit & security tests covering SHA-256 normalization, key-aligned diffs, BFS blast radius, cycles, SoD, post-commit release governance, two-phase commit aborts, OWASP LLM06 fingerprint enforcement, ledger tamper detection, and Markdown/HTML injection escaping
- `manifest.yml` — Forge app manifest (`nodejs22.x`, *Runs on Atlassian* zero external egress: `jira:globalPage`, `jira:issuePanel`, `confluence:contentBylineItem`, `jira:workflowValidator`, `rovo:mcp`, `rovo:skill`, `rovo:agent`, 4 `action`s, 2 `trigger`s, and `sql`)

---

## Local Development & Verification

```bash
npm install
npm run typecheck
npm test
npm run build
```

To preview the React Custom UI locally in a browser (using the standalone deterministic engine adapter):

```bash
npm run dev:ui
```

To deploy to an Atlassian Forge site (using the project-local `@forge/cli` wrapper on Windows, or `./node_modules/.bin/forge` on Linux/macOS):

```powershell
.\scripts\forge-cli.ps1 login
.\scripts\forge-cli.ps1 site provision
.\scripts\forge-cli.ps1 register
npm run build
.\scripts\forge-cli.ps1 deploy
.\scripts\forge-cli.ps1 install --demo-site
```

---

## Judge Testing Guide (Zero Friction)

- **Forge App ID**: `22b1d3e6-dd70-464e-9fad-f148139c4479` (`ari:cloud:ecosystem::app/22b1d3e6-dd70-464e-9fad-f148139c4479`)
- **0-Login Interactive Preview**: [https://weoxx62.github.io/TraceGate-Codegeist2026/](https://weoxx62.github.io/TraceGate-Codegeist2026/)
- **Full Submission Guide & Signed Installation Link**: [docs/DEVPOST_SUBMISSION.md](./docs/DEVPOST_SUBMISSION.md)

1. Install **TraceGate** on your Jira + Confluence site and open **Apps -> TraceGate** in Jira.
2. Explore the 3 regulated baselines in the left rail (**MedTech IEC 62304**, **FinTech EU DORA**, **Automotive ISO 26262**), hover nodes to isolate causal paths, click any failing control row to inspect full remediation steps, and test **Format-Only Test** in the right inspector (`0` false positives).
3. Open **Fault Lab** (top right) -> **Seed Workspace** to create real linked `[TraceGate Demo]` issues in your selected Jira project (and a live Confluence SOP page), then inspect the native **TraceGate Evidence Gate** (`jira:issuePanel`), **TraceGate Spec Status** (`confluence:contentBylineItem`), and **TraceGate Compliance Auditor** in **Rovo Chat**.
4. Open **MCP & Agents** to invoke `evaluate-release-gate`, `inspect-evidence-diff`, `commit-governed-release`, and `test-unverified-commit` (`OWASP LLM06` Two-Phase Commit rejection).
5. Click **Co-Sign as Lead QA** in the top bar (`100% ALLOW`), click **Commit Release** to perform the Two-Phase Commit Jira transition, and open **View Certificate** or **Audit Ledger** to verify the SHA-256 hash chain and export `.md` / printable `.html` compliance reports.

---

## License & Policies

Licensed under the [Apache License 2.0](./LICENSE) · [Security Architecture](./SECURITY.md) · [Privacy Policy](./PRIVACY.md) · [Terms of Service](./TERMS.md)
