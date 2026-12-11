# PROGRESS — noir-chart

Maintained by the Coordinator. **Single source of truth** for phase status, assignments and decisions — a new Coordinator session must be able to resume from this file alone (do not rely on chat history).
Plan: `MASTER_PROMPT.md` §7 (DAG). Budget policy: `MASTER_PROMPT.md` §0.2 ("Codex carries the load").

_Last updated: 2026-12-11_

## Phase status

| Phase | Owner (model) | Status | Branch / workspace | Notes |
|---|---|---|---|---|
| C0 Spec & API | Claude Opus | ✅ Done — approved at Gate C0 | `current` (pre-git) | `docs/spec/{PRD,API,REGISTRY}.md`; all "Default (can change)" items accepted |
| C1 Foundation | Codex `gpt-6.2-sol` High | ✅ Done | `main` @ e3417bc | Repo https://github.com/hoangntm/noir-chart; CI run 48787447896 green (Node 20/22); both domains HTTP 200 "Coming soon". Astro site uses Angular 21.2 (Analog needs it); APF package + example stay Angular 20.3; Changesets pinned to 2.31.1 (v3 fails on Node 20) |
| C3 Video → DESIGN.md | Claude Opus (one pass) | ✅ Done — Gate C3 **provisionally** approved (owner to review) | being committed via PR `docs/c3-design` | Direction "The Quiet Instrument": ground #E5E6E8, ink #0B0B0C, colour/motion reserved for data, 8-colour "Still" palette; all 58 tokens light+dark; contrast check passes (text ≥ 5.21:1, series ≥ 3.12:1). Report `docs/design/C3-REPORT.md` |
| C2 chart-core | Codex High | 🟡 In progress | `feat/c2-chart-core` (worktree `~/orca/workspaces/noir-chart/c2-chart-core`) | Public-API review by separate Codex worker (`codex review`, High) |
| C4a React | Codex High | ⏸ Blocked by C2, C3 | — | |
| C4b Angular | Codex High | ⏸ Blocked by C2, C3 | — | |
| C5 CLI + registry build | Codex High | 🟡 In progress | `feat/c5-cli-registry` (worktree `~/orca/workspaces/noir-chart/c5-cli-registry`) | Brief `coordination/briefs/C5.md` |
| C5b CLI e2e | Codex High | ⏸ Blocked by C4a, C4b, C5 | — | |
| C6 Website | Codex High (build + critique rounds) + Claude Opus final taste pass ×1 | ⏸ Blocked by C3, C4a, C4b | — | Gate 🚦, ≥3 Codex polish rounds |
| C7 Release | Codex High + separate Codex review | ⏸ Blocked by C5b, C6 | — | Gate 🚦 npm login/org by owner |

## Next actions (for the next Coordinator session)

1. ~~Dispatch C1 and C3~~ — done 2026-12-11 (see Dispatch register). Commands used, for reference:
   - C1: `orca orchestration worker-start --environment local --spec-file coordination/briefs/C1.md --task-title "C1 Foundation" --worktree current --agent codex --model gpt-6.2-sol --effort high --json`
   - C3: `orca orchestration worker-start --environment local --spec-file coordination/briefs/C3.md --task-title "C3 Video to DESIGN.md" --worktree current --agent claude --model claude-opus-5-5 --json`
2. Wait for `worker_done` (Orca wakes the Coordinator session that dispatched).
3. ~~On C1 done: dispatch C2 + C5~~ — done. When C2/C5 report a PR: dispatch a separate Codex review worker (`codex review --base main`, gpt-6.2-sol, high) per PR; send fixes back to the author worker; merge with `gh pr merge --squash` once review is clean and CI green. C3's files (untracked in the main checkout) must be committed via a `docs/c3-design` PR by a Codex worker once C3 is provisionally approved.
4. ~~Gate C3~~ — provisionally approved. C4a/C4b start once C2 is merged (they need both C2 and C3). C4a brief must include: build the `chart-theme` registry item from `docs/design/chart-theme.tokens.json` / `tokens.css` into `registry/shared/` (C3 worker's handoff note).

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
| 2026-12-11 | **Gate C3 approved provisionally by Coordinator (owner away — owner to review).** Direction "The Quiet Instrument" accepted. Answers to C3 questions: (1) reference frames gitignored, kept locally only; (2) site default theme follows the OS; (3) logo = C3's line-mark placeholder for now; (4) hero/story data = NOAA CO₂ + NASA GISTEMP (public domain); (5) presets keep chart backgrounds transparent (`--chart-surface` not painted); (6) `--chart-N` overwrite rule unchanged (CLI asks first). | Coordinator |
| 2026-12-11 | Docs-only PRs (design, progress) are merged on green CI without a `codex review` worker; the review rule applies to code, public API and release PRs. | Coordinator |
| 2026-12-11 | **Budget policy "Codex carries the load"** adopted (see MASTER_PROMPT §0.1, §0.2, §7). Applies from the next task; nothing was running on Claude at adoption time. C5/C5b upgraded from Codex Medium to Codex High (they are code + tests). Reviews formerly assigned to Claude (C2 public API, C6 critique rounds, C7 release) moved to separate Codex `codex review` workers; Claude keeps only C3 and one final C6 taste pass. | Owner |

## Open questions (ask at next gate)

- Owner to review Gate C3 provisional decisions (see Decisions log 2026-12-11 "Gate C3").

## Dispatch register

| Phase | Run | Task | Dispatch | Agent/model | Result |
|---|---|---|---|---|---|
| C0 | `run_d3749d85d9b6` | `task_c2c46c14f905` | `ctx_edb1bf9ef963` | claude / claude-opus-5-5 | succeeded |
| C1 | `run_d3749d85d9b6` | `task_9c88b7321408` | `ctx_9f6a769b23e2` | codex / gpt-6.2-sol / high | succeeded |
| C2 | `run_d3749d85d9b6` | `task_46c444b7be91` | `ctx_b85df8371000` | codex / gpt-6.2-sol / high | running |
| C5 | `run_d3749d85d9b6` | `task_656cb547a34b` | `ctx_e205287e26f9` | codex / gpt-6.2-sol / high | running |
| C3 | `run_d3749d85d9b6` | `task_de64a7a6d589` | `ctx_fc152674fb38` | claude / claude-opus-5-5 | succeeded |

## Activity log

- 2026-12-11 — Coordinator initialised `PROGRESS.md`; dispatched C0 to an Orca Claude Opus worker.
- 2026-12-11 — C0 done (PRD 210 lines, API 1851, REGISTRY 498; shadcn registry schemas verified against shadcn@4.24.1). Coordinator review: pass. Note: core < 10 kB budget is tight given createChartModel/LTTB/a11y helpers — C2 must measure early; if over, owner chooses subpath exports vs raising the budget.
- 2026-12-11 — Gate C0 approved by owner. Installed design skills. Adopted the budget policy; updated MASTER_PROMPT.md §0.1/§0.2/§7/§8; wrote briefs `coordination/briefs/C1.md` and `C3.md`. Recommended a fresh Coordinator session for the C1/C3 phase.
- 2026-12-11 — Owner away; autonomy granted. Dispatched C1 (Codex High) and C3 (Claude Opus) in parallel.
- 2026-12-11 — C1 done and verified from report + CI (run 48787447896 success at e3417bc). Dispatched C2 and C5 (Codex High) on new worktrees.
- 2026-12-11 — C3 done (Claude Opus, single pass). Gate C3 provisionally approved. Dispatched C3-commit (Codex Medium) to commit design docs via PR.
