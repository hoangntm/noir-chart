# PROGRESS — noir-chart

Maintained by the Coordinator. **Single source of truth** for phase status, assignments and decisions — a new Coordinator session must be able to resume from this file alone (do not rely on chat history).
Plan: `MASTER_PROMPT.md` §7 (DAG). Budget policy: `MASTER_PROMPT.md` §0.2 ("Codex carries the load").

_Last updated: 2026-12-11_

## Phase status

| Phase | Owner (model) | Status | Branch / workspace | Notes |
|---|---|---|---|---|
| C0 Spec & API | Claude Opus | ✅ Done — approved at Gate C0 | `current` (pre-git) | `docs/spec/{PRD,API,REGISTRY}.md`; all "Default (can change)" items accepted |
| C1 Foundation | Codex `gpt-6.2-sol` High | 🟡 In progress | `current` (does `git init`) | Brief: `coordination/briefs/C1.md` |
| C3 Video → DESIGN.md | Claude Opus (one pass) | 🟡 In progress (parallel with C1) | `current`, writes only `DESIGN.md` + `docs/design/**` | Brief: `coordination/briefs/C3.md`. Gate 🚦 |
| C2 chart-core | Codex High | ⏸ Blocked by C1 | — | Public-API review by separate Codex worker (`codex review`, High) |
| C4a React | Codex High | ⏸ Blocked by C2, C3 | — | |
| C4b Angular | Codex High | ⏸ Blocked by C2, C3 | — | |
| C5 CLI + registry build | Codex High | ⏸ Blocked by C1 | — | |
| C5b CLI e2e | Codex High | ⏸ Blocked by C4a, C4b, C5 | — | |
| C6 Website | Codex High (build + critique rounds) + Claude Opus final taste pass ×1 | ⏸ Blocked by C3, C4a, C4b | — | Gate 🚦, ≥3 Codex polish rounds |
| C7 Release | Codex High + separate Codex review | ⏸ Blocked by C5b, C6 | — | Gate 🚦 npm login/org by owner |

## Next actions (for the next Coordinator session)

1. ~~Dispatch C1 and C3~~ — done 2026-12-11 (see Dispatch register). Commands used, for reference:
   - C1: `orca orchestration worker-start --environment local --spec-file coordination/briefs/C1.md --task-title "C1 Foundation" --worktree current --agent codex --model gpt-6.2-sol --effort high --json`
   - C3: `orca orchestration worker-start --environment local --spec-file coordination/briefs/C3.md --task-title "C3 Video to DESIGN.md" --worktree current --agent claude --model claude-opus-5-5 --json`
2. Wait for `worker_done` (Orca wakes the Coordinator session that dispatched).
3. On C1 done: verify report evidence (CI URL green, both domains 200); then dispatch C2 (Codex High) and C5 (Codex High) on feature branches (`--worktree new-child`). Ask a Codex worker to commit C3's files once C3 is approved.
4. On C3 done: Gate C3 — owner is away, so per the 2026-12-11 autonomy decision the Coordinator approves **provisionally** if acceptance is met, logs it, and continues to C4a/C4b.

## Budget policy (summary — full text in MASTER_PROMPT §0.2)

- Claude only for taste/decision work, once each: C0 spec (done), C3 DESIGN.md + motion spec, one final taste pass on the website (C6).
- Codex `gpt-6.2-sol` for all code/tests (High), every review via a separate `codex review` worker (High), UI critique rounds (High), repetitive work (Medium).
- Never fast mode: always pass `--model gpt-6.2-sol --effort high|medium`; no fast/priority service tier (`~/.codex/config.toml` has `service_tier = "default"`).
- Coordinator reads worker reports + CI only; no full-diff reads; no re-running tests/builds unless evidence is missing or contradictory; propose a fresh Coordinator session at each major phase.

## Environment (checked 2026-12-11)

- Tools: `gh` (hoangntm, SSH), `wrangler` (OAuth), `pnpm`, Node v24.20.0, `codex` 0.177.0 (default model `gpt-6.2-sol`), `ffmpeg`, Orca 1.4.304.
- `CLOUDFLARE_DNS_TOKEN` set; `CLOUDFLARE_API_TOKEN` not set (keep it that way).
- Video `/Users/ccvs023/Downloads/website-style.mp4` present.
- Design skills installed globally (2026-12-11) at `~/.agents/skills/`: impeccable, design-taste-frontend, design-motion-principles, gsap-core, gsap-timeline, gsap-scrolltrigger, gsap-performance (via `npx skills add -g`), fixing-motion-performance (fetched via `npx ui-skills get ibelick/fixing-motion-performance`, because the upstream repo no longer exposes it to `skills add`).
- Codex: owner is logged in with 2 accounts and switches manually when one runs out. Coordinator never switches accounts.

## Decisions log

| Date | Decision | By |
|---|---|---|
| 2026-12-11 | Locked decisions in MASTER_PROMPT §2 adopted as-is. | Owner |
| 2026-12-11 | C0 ran in the current folder (no git yet); its docs are committed in C1's first commit. | Coordinator |
| 2026-12-11 | **Gate C0 approved.** All spec defaults accepted: palette 8 (`--chart-1..8`); default timeZone UTC; React/Angular budgets 12/16 kB; browsers last 2 + iOS 16.4; English-only built-in strings (overridable); hiding all series allowed; LTTB downsampling on by default; adapter angles in degrees; log axis ≤ 0 not drawn but shown in tooltip/table; keep `--chart-N` names (our CLI asks before overwriting); exit code 5 for skipped conflicts; no proxy support in v0.1.0 (no `undici`); item type `registry:component`; publish `/r/<fw>/registry.json`; added APIs (`createPointScale`, `Scatter`, `RadialBar`, `createChartModel`/`createPolarModel`/`navigate`/`describeChart`), one mark kind per chart, extra CLI flags. | Owner |
| 2026-12-11 | C3 runs in parallel with C1 (DAG: C0 → C3 instead of C1 → C3). | Owner |
| 2026-12-11 | Workers install/run missing skills and tooling themselves without asking. | Owner |
| 2026-12-11 | **Owner away — autonomy granted.** Coordinator carries out all next steps itself. Gates C3 and C6 are approved **provisionally** by the Coordinator when acceptance criteria are met (logged here as "provisional — owner to review"). The Coordinator still stops for owner-only/irreversible steps: npm login + `noir-ui` org + Trusted Publishing and the actual `0.1.0` publish (C7). Continue in the current Coordinator session (no new session needed while owner is away). | Owner |
| 2026-12-11 | **Budget policy "Codex carries the load"** adopted (see MASTER_PROMPT §0.1, §0.2, §7). Applies from the next task; nothing was running on Claude at adoption time. C5/C5b upgraded from Codex Medium to Codex High (they are code + tests). Reviews formerly assigned to Claude (C2 public API, C6 critique rounds, C7 release) moved to separate Codex `codex review` workers; Claude keeps only C3 and one final C6 taste pass. | Owner |

## Open questions (ask at next gate)

- (none open)

## Dispatch register

| Phase | Run | Task | Dispatch | Agent/model | Result |
|---|---|---|---|---|---|
| C0 | `run_d3749d85d9b6` | `task_c2c46c14f905` | `ctx_edb1bf9ef963` | claude / claude-opus-5-5 | succeeded |
| C1 | `run_d3749d85d9b6` | `task_9c88b7321408` | `ctx_9f6a769b23e2` | codex / gpt-6.2-sol / high | running |
| C3 | `run_d3749d85d9b6` | `task_de64a7a6d589` | `ctx_fc152674fb38` | claude / claude-opus-5-5 | running |

## Activity log

- 2026-12-11 — Coordinator initialised `PROGRESS.md`; dispatched C0 to an Orca Claude Opus worker.
- 2026-12-11 — C0 done (PRD 210 lines, API 1851, REGISTRY 498; shadcn registry schemas verified against shadcn@4.24.1). Coordinator review: pass. Note: core < 10 kB budget is tight given createChartModel/LTTB/a11y helpers — C2 must measure early; if over, owner chooses subpath exports vs raising the budget.
- 2026-12-11 — Gate C0 approved by owner. Installed design skills. Adopted the budget policy; updated MASTER_PROMPT.md §0.1/§0.2/§7/§8; wrote briefs `coordination/briefs/C1.md` and `C3.md`. Recommended a fresh Coordinator session for the C1/C3 phase.
- 2026-12-11 — Owner away; autonomy granted. Dispatched C1 (Codex High) and C3 (Claude Opus) in parallel.
