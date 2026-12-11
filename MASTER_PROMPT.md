# MASTER PROMPT — noir-chart (`chart.noir.io.vn`)

> **Cách dùng:** Mở một phiên agent mới tại `/Users/ccvs023/Developer/noir-chart` và ra lệnh:
> "Đọc và thực thi `MASTER_PROMPT.md`. Bạn là Coordinator."
> Phiên đó sẽ đọc file này, lập trạng thái, rồi giao việc cho các worker qua **Orca Orchestration skill**.
> Bạn có thể giao riêng một phase bằng lệnh: "Thực thi phase C2 trong `MASTER_PROMPT.md`".

---

## 0. Vai trò & cách vận hành

### 0.1 Coordinator (phiên đọc file này)
- **Model khuyến nghị:** Claude Opus (Claude Pro). Nếu hết quota, chuyển sang Codex `gpt-6.2-sol`, reasoning High.
- **Chạy gọn (chính sách "Codex gánh chính", áp dụng từ 2026-12-11):**
  - Chỉ đọc báo cáo của worker và kết quả CI. **Không** tự đọc toàn bộ diff.
  - **Không** tự chạy lại test/build, trừ khi báo cáo mâu thuẫn hoặc thiếu bằng chứng.
  - Mỗi khi sang một phase lớn, đề nghị chủ dự án mở **phiên Coordinator mới**. Trạng thái nằm trong `PROGRESS.md`, không dựa vào lịch sử chat.
- **Việc của Coordinator:**
  - Duy trì `PROGRESS.md` ở thư mục gốc repo: phase nào xong, ai đang làm gì, quyết định nào đã chốt.
  - Giao việc cho worker theo DAG ở mục 7, mỗi worker trên một **worktree/branch riêng**.
  - Review kết quả, merge vào `main` khi đạt tiêu chí nghiệm thu (acceptance criteria).
  - Dừng lại hỏi chủ dự án ở mỗi **🚦 Gate**. Không tự vượt gate.
- **Coordinator không tự viết khối lượng code lớn.** Code giao cho worker.

### 0.2 Workers — chính sách ngân sách token "Codex gánh chính" (từ 2026-12-11)
| Loại việc | Model |
|---|---|
| Việc cần gu/quyết định, **mỗi việc chỉ một lần**: (1) viết spec/API (C0, đã xong), (2) viết `DESIGN.md` + motion spec (C3), (3) **một** vòng chốt gu cuối cho website (C6) | Claude Opus |
| Toàn bộ code và test: engine, adapter, CLI, registry, website | Codex `gpt-6.2-sol`, reasoning **High** |
| **Mọi** lượt review (code, public API, release): một worker Codex **riêng** chạy `codex review` | Codex `gpt-6.2-sol`, reasoning **High** |
| Các vòng critique UI: Lighthouse, axe, Playwright screenshot, tự đọc `SKILL.md` của impeccable/Taste rồi áp checklist | Codex `gpt-6.2-sol`, reasoning **High** |
| Việc lặp lại: docs, lint fix, test bổ sung | Codex `gpt-6.2-sol`, reasoning **Medium** |

**Quy tắc dispatch Codex (bắt buộc):**
- Luôn ghi rõ `--agent codex --model gpt-6.2-sol --effort high|medium` khi gọi `orca orchestration worker-start`.
- **TUYỆT ĐỐI không bật fast mode.** Không truyền service tier `fast`/`priority`. Giữ `service_tier = "default"` trong `~/.codex/config.toml`.
- Chủ dự án đã đăng nhập 2 tài khoản Codex và tự chuyển tài khoản khi hết quota. Coordinator không tự đổi tài khoản.
- Skill thiết kế (§5.1) đã cài global tại `~/.agents/skills/<name>/SKILL.md` (dùng được cho cả Claude và Codex). Worker tự cài/chạy những gì còn thiếu, không dừng lại hỏi.

### 0.3 Nguyên tắc bất biến
1. **Độc lập tuyệt đối:** dự án này **không** chia sẻ code, package, token hay design system với `noir-grid` hay bất kỳ repo nào khác. Điểm chung duy nhất là scope npm `@noir-ui`.
2. **Không đoán:** điều gì chưa rõ thì ghi vào `PROGRESS.md › Open questions` và hỏi ở gate gần nhất.
3. **Không commit bí mật** (token, key). Lấy credentials từ biến môi trường hoặc CLI đã đăng nhập sẵn trên máy.
4. Mọi PR vào `main` phải pass CI.
5. Viết code, comment, commit và docs bằng **tiếng Anh**. Báo cáo cho chủ dự án bằng **tiếng Việt**.

---

## 1. Bối cảnh sản phẩm
**noir-chart** là bộ thư viện biểu đồ (chart) **miễn phí, mã nguồn mở (MIT)** cho React và Angular, thiết kế tối giản, tinh tế, dễ đổi theme.
- Phân phối theo mô hình **shadcn/ui**: người dùng **sở hữu code** (CLI copy source preset vào dự án), còn phần lõi toán học (`chart-core`) cài qua npm.
- Một lõi TypeScript thuần dùng chung, hai adapter React và Angular hoạt động giống hệt nhau.
- **Phong cách thống nhất:** cả chart component lẫn website `chart.noir.io.vn` đều bám sát ngôn ngữ thiết kế trong video `/Users/ccvs023/Downloads/website-style.mp4`.
- **a11y hàng đầu:** mỗi chart có `role="img"`, mô tả tự động, điều hướng điểm dữ liệu bằng bàn phím, có tuỳ chọn bảng dữ liệu thay thế.
- Website giới thiệu đạt chuẩn có thể gửi **Awwwards**.

Thuộc hệ sinh thái `noir.io.vn` của chủ dự án (GitHub: `hoangntm`).

---

## 2. Quyết định đã chốt (không thay đổi nếu chưa hỏi)
| Mục | Giá trị |
|---|---|
| Repo | GitHub `hoangntm/noir-chart` (public), local `/Users/ccvs023/Developer/noir-chart` |
| Framework v1 | React 19+, Angular 20+ (standalone, Signals, zoneless-compatible). Vue/Svelte để v2 |
| Monorepo | pnpm workspaces + Turborepo, TypeScript strict |
| Styling | Tailwind CSS v4 + CSS variables (`--chart-1..n`, `--chart-grid`, `--chart-axis`, `--chart-surface`…). Phát hành thêm `@noir-ui/chart-react/styles.css` và `@noir-ui/chart-angular/styles.css` dựng sẵn cho người không dùng Tailwind |
| Website | **Astro** + MDX, nhúng island React và Angular |
| Test | Vitest (unit), Playwright (e2e + visual screenshot regression) |
| Release | Changesets, npm Trusted Publishing (GitHub Actions OIDC) + provenance |
| Hosting | Cloudflare Workers (static assets) |
| Domain | `chart.noir.io.vn` (chính), `chart.hoangntm.cv` (mirror) |
| License | MIT |

---

## 3. Package & API

### 3.1 Danh sách package npm
| Package | Mô tả |
|---|---|
| `@noir-ui/chart-core` | Engine toán học TS thuần, **0 runtime dependency**, ESM + types, tree-shakable |
| `@noir-ui/chart-react` | Primitive SVG + hooks, peer dependency `react` |
| `@noir-ui/chart-angular` | Standalone components + Signals, đóng gói bằng `ng-packagr` (APF), peer dependency `@angular/core` |
| `@noir-ui/chart` | CLI (bin `noir-chart`), chạy bằng `npx @noir-ui/chart@latest <cmd>` |

> Nếu scope `@noir-ui` không tạo được trên npm, **dừng lại hỏi chủ dự án** (phương án dự phòng: `@noirdev`). Không tự đổi tên.

### 3.2 API `chart-core` (bản phác, C0 sẽ hoàn thiện)
- **Scales:** `createLinearScale`, `createTimeScale`, `createBandScale`, `createLogScale` (domain, range, nice, ticks, invert).
- **Path & Geometry:** `linePath` (linear, monotone, step), `areaPath`, `barRects`, `stackSeries`, `pieArcs`.
- **Hit-testing & Tooltip:** `findNearestPoint` (Voronoi/quadtree hoặc binary search theo trục X), `formatTick` (dùng `Intl.NumberFormat` / `Intl.DateTimeFormat`).
- **Animation timing:** interpolation helper cho morph path khi dữ liệu thay đổi.
- **Yêu cầu bắt buộc:** hàm thuần, deterministic, 0 đụng DOM, SSR-safe.

### 3.3 Adapter React & Angular
- **Primitives:** `<Chart>`, `<Line>`, `<Area>`, `<Bar>`, `<Pie>`, `<Axis>`, `<Grid>`, `<Tooltip>`, `<Legend>`.
- **Responsive:** tự co giãn theo container bằng `ResizeObserver` (fallback kích thước mặc định khi SSR).
- **React:** `'use client'` đặt đúng chỗ, RSC-safe.
- **Angular:** standalone, Signals (`input()`, `computed()`), `ChangeDetectionStrategy.OnPush`, zoneless-compatible, SSR-safe.

### 3.4 Tương tác & a11y
- Hover/touch crosshair mượt (chỉ dùng `transform` / `opacity`), hỗ trợ touch trên mobile.
- **Bàn phím:** `Tab` vào chart, phím mũi tên trái/phải để di chuyển qua từng điểm dữ liệu, đọc giá trị qua `aria-live`.
- Có prop/tuỳ chọn render bảng `<table>` ẩn (`sr-only`) hoặc nút toggle xem dạng bảng.
- Tôn trọng `prefers-reduced-motion` (tắt morph/draw animation).

---

## 4. Registry & CLI (mô hình shadcn)

### 4.1 Registry
- **Nguồn:** `registry/react/<item>/…`, `registry/angular/<item>/…`, manifest `registry.json` theo **đúng schema registry của shadcn** (`https://ui.shadcn.com/schema/registry.json`).
- **Build ra file tĩnh:**
  - `https://chart.noir.io.vn/r/react/<item>.json`
  - `https://chart.noir.io.vn/r/angular/<item>.json`
  - và `https://chart.noir.io.vn/r/index.json`
- **Preset v1:**

| Item | Mô tả |
|---|---|
| `line-chart` | Biểu đồ đường (đơn & đa chuỗi, monotone/linear) |
| `area-chart` | Biểu đồ miền (gradient, stacked) |
| `bar-chart` | Biểu đồ cột (dọc, ngang, grouped, stacked) |
| `pie-chart` | Biểu đồ tròn & donut |
| `radial-chart` | Biểu đồ vòng tiến độ / radial bar |
| `sparkline` | Biểu đồ mini không trục cho KPI card |
| `scatter-chart` | Biểu đồ phân tán |
| `chart-tooltip` | Tooltip tuỳ biến theo style video |
| `chart-legend` | Chú giải tương tác (bấm ẩn/hiện series) |
| `chart-theme` | CSS variables & preset bảng màu |

- **Tương thích bắt buộc:** `npx shadcn@latest add https://chart.noir.io.vn/r/react/line-chart.json` phải chạy được trong một dự án shadcn React.

### 4.2 CLI `@noir-ui/chart`
| Lệnh | Chức năng |
|---|---|
| `init` | Phát hiện framework (React/Angular), package manager, Tailwind; tạo `noir-chart.json` |
| `add <items...>` | Tải JSON từ registry, giải dependency, ghi file, cài npm deps (`--overwrite`, `--path`, `--yes`) |
| `diff [item]` | So sánh file local với registry |
| `list` | Liệt kê preset |

Hỗ trợ `NOIR_CHART_REGISTRY_URL` khi dev/test. Node ≥ 20, ít dependency.

---

## 5. Phong cách & Website `chart.noir.io.vn`

### 5.1 Skill bắt buộc dùng (đọc SKILL.md trước khi làm)
- **impeccable** (https://impeccable.style, https://github.com/pbakaus/impeccable): tạo `DESIGN.md`, critique và polish từng vòng.
- **design-taste-frontend** (Taste Skill): chống giao diện "AI slop", copy rõ ràng, có finish gate.
- **design-motion-principles**: motion có mục đích.
- **gsap-core**, **gsap-timeline**, **gsap-scrolltrigger**, **gsap-performance**.
- **fixing-motion-performance**: audit cuối.

### 5.2 Phân tích video `website-style.mp4` (bắt buộc ở C3)
- Video mẫu: `/Users/ccvs023/Downloads/website-style.mp4`.
- Bước đầu của C3 là xem/trích xuất khung hình từ video này để ghi lại chính xác: bảng màu, tỷ lệ khoảng trắng, typography, độ dày nét, kiểu chuyển động (easing, timing), và cảm giác tối giản tinh tế.
- **Cùng một `DESIGN.md` quy định style cho cả chart component lẫn website.**

### 5.3 Ý tưởng website `chart.noir.io.vn`
- **Concept:** "Data in motion". Dữ liệu là nhân vật chính.
- **Hero (khoảnh khắc chính):** một đường chart tối giản, tinh tế theo đúng style video, phản hồi mượt theo con trỏ chuột.
- **Scroll story:** khi cuộn trang, đường dữ liệu tự vẽ ra và chuyển dạng mượt giữa line → area → bar.
- **Gallery sống:** các preset chart kèm công cụ đổi theme/bảng màu trực tiếp và nút copy code / lệnh CLI.
- **Trang:**
  - `/` Landing
  - `/docs`: Introduction, Installation, CLI, React, Angular, Core API, Theming, Accessibility
  - `/gallery`: toàn bộ preset v1
  - `/themes`: tạo bảng màu, xuất CSS variables
  - `/changelog`
- **Nội dung:** tiếng Anh, ngắn gọn, tinh tế.

### 5.4 Ngưỡng chất lượng (bắt buộc trước khi release)
- Lighthouse ≥ 95 ở cả 4 mục, LCP < 2.0s, CLS < 0.05, INP < 200ms trên mobile.
- Đạt WCAG 2.2 AA. Toàn site dùng được bằng bàn phím. Có phương án `prefers-reduced-motion`.
- Visual regression test (Playwright screenshot) xanh cho toàn bộ preset.

---

## 6. Hạ tầng có sẵn trên máy (đã đăng nhập)
- `gh`: tài khoản `hoangntm`, giao thức SSH.
- `wrangler`: đã login OAuth (Workers, Pages, routes).
- Cloudflare DNS/Zone API: token nằm trong biến môi trường `CLOUDFLARE_DNS_TOKEN`.
  - **KHÔNG** đặt biến `CLOUDFLARE_API_TOKEN`, vì wrangler sẽ dùng token đó và mất quyền deploy Workers.
- Account Cloudflare: `14c5643f1393d5d037e8bf0c19c05218`.
- Zone: `noir.io.vn` và `hoangntm.cv`.
- Deploy: Worker `noir-chart-web` với static assets. Gắn **Workers Custom Domain** `chart.noir.io.vn` và `chart.hoangntm.cv`.
- `npm`: chủ dự án sẽ tự `npm login` và tạo org ở C7. Coordinator dừng lại nhắc khi tới bước đó.

---

## 7. Lộ trình (DAG) — lưu ý C4 phụ thuộc C3

> **Điều chỉnh 2026-12-11 (chủ dự án duyệt):** C3 chạy **song song với C1** ngay sau Gate C0 (C3 chỉ ghi `DESIGN.md` và `docs/design/**`, không phụ thuộc foundation).

```mermaid
flowchart LR
  C0["C0 Spec"] --> C1["C1 Foundation"]
  C1 --> C2["C2 chart-core"]
  C0 --> C3["C3 Video -> DESIGN.md"]
  C1 --> C5["C5 CLI + registry build"]
  C2 --> C4a["C4a React"]
  C2 --> C4b["C4b Angular"]
  C3 --> C4a
  C3 --> C4b
  C3 --> C6["C6 Website"]
  C4a --> C6
  C4b --> C6
  C4a --> C5b["C5b CLI e2e"]
  C4b --> C5b
  C5 --> C5b
  C5b --> C7["C7 Release"]
  C6 --> C7
```

### C0 — Spec & API · Claude Opus · 🚦 Gate
- **Việc:** viết `docs/spec/PRD.md`, `docs/spec/API.md` (scales, paths, hit-test, primitives), `docs/spec/REGISTRY.md`.
- **Nghiệm thu:** API đủ để code C2/C4 mà không phải hỏi lại; nêu rõ edge case (dữ liệu rỗng, 1 điểm, giá trị âm, NaN/null, container 0px).
- 🚦 **Chủ dự án duyệt spec.**

### C1 — Foundation · Codex High
- **Việc:** `git init`, `README.md`, `LICENSE` (MIT), pnpm workspaces, Turborepo, TS strict, lint, Vitest, Playwright, Changesets, CI, skeleton `packages/{core,react,angular,cli}`, `registry/`, `apps/web` (Astro), `examples/{next,angular}`. Tạo repo `hoangntm/noir-chart` và deploy thử "Coming soon" lên `chart.noir.io.vn` + `chart.hoangntm.cv`.
- **Nghiệm thu:** `pnpm i && pnpm build && pnpm test` xanh; CI xanh; hai domain mở được.

### C2 — chart-core · Codex High
- **Việc:** implement `API.md`; unit test cho toàn bộ scales, paths, stack, arc, hit-test, format.
- **Nghiệm thu:** coverage ≥ 90%, 0 dependency, bundle < 10kB min+gzip.
- **Review:** worker Codex riêng (`codex review`, High) review public API trước khi merge.

### C3 — Phân tích video + Design · Claude Opus (một lần) · 🚦 Gate
- **Việc:** phân tích `/Users/ccvs023/Downloads/website-style.mp4` → viết `DESIGN.md` (áp cho cả component lẫn website), tokens CSS (`chart-theme`), motion spec, wireframe các trang.
- 🚦 **Chủ dự án duyệt hướng thiết kế.**

### C4a — React primitives + presets · Codex High
- **Việc:** `@noir-ui/chart-react` + toàn bộ preset trong `registry/react/*` theo đúng `DESIGN.md`; `examples/next`; Playwright visual regression + a11y.
- **Nghiệm thu:** visual test xanh; axe 0 vi phạm nghiêm trọng; SSR không lỗi hydration.

### C4b — Angular primitives + presets · Codex High
- **Việc:** tương tự C4a cho `@noir-ui/chart-angular` + `examples/angular` (Signals, zoneless-compatible).

### C5 — CLI + registry build · Codex High
- **Việc:** script build registry (validate schema shadcn) và CLI `@noir-ui/chart`.
- **C5b (sau C4a/C4b):** e2e CLI trên project Next.js và Angular mới tạo; kiểm tra `npx shadcn add <url>`.

### C6 — Website · Codex High (code + critique) + Claude chốt gu 1 lần · 🚦 Gate
- **Việc:** làm theo mục 5. Mỗi vòng: Codex dựng → **worker Codex riêng** (High) chạy critique: Lighthouse, axe, Playwright screenshot, tự đọc `SKILL.md` của impeccable + design-taste-frontend rồi áp checklist/finish gate → Codex sửa. **Tối thiểu 3 vòng polish.** Sau vòng cuối: **Claude Opus chốt gu đúng một lần**.
- **Nghiệm thu:** đạt toàn bộ ngưỡng ở mục 5.4.
- 🚦 **Chủ dự án duyệt.**

### C7 — Release · Codex + review bằng worker Codex riêng (`codex review`, High) · 🚦 Gate
- **Việc:**
  - 🚦 Nhắc chủ dự án tạo/đăng nhập npm (org `noir-ui`), cấu hình Trusted Publishing cho 4 package.
  - Changeset `0.1.0`, publish có provenance.
  - Deploy website production, smoke test cài thật bằng npm, pnpm, yarn và bun.
  - Chuẩn bị bộ ảnh/video và mô tả để gửi Awwwards.

---

## 8. Mẫu brief cho worker (Coordinator dùng khi giao việc qua Orca)
```
Project: noir-chart (/Users/ccvs023/Developer/noir-chart) — read MASTER_PROMPT.md sections 0–6 first.
Dispatch: --agent codex --model gpt-6.2-sol --effort high|medium (never fast/priority tier) — or Claude Opus only for C3 / C6 final taste pass.
Task: <Phase ID + tên>
Branch/worktree: feat/<phase>-<slug>
Inputs: <file spec/design liên quan>
Do: <danh sách việc cụ thể>
Don't: touch files outside <paths>; add deps without justification; change public API without asking.
Acceptance: <tiêu chí từ mục 7>
Report back: summary, files changed, test results, open questions.
```

## 9. Quy ước
- **Branch:** `feat/*`, `fix/*`, `docs/*`, `chore/*`.
- **Commit:** Conventional Commits.
- **PR:** mô tả rõ, kèm screenshot/video nếu thay đổi UI hoặc chart preset.
- Mỗi PR thay đổi package phải có changeset.
- Không để `any` lọt vào public types.
- Không thêm dependency nặng (d3 nguyên gói, lodash, moment…).

## 10. Định nghĩa hoàn thành v0.1.0
- [ ] 4 package đã lên npm, cài được bằng npm, pnpm, yarn và bun.
- [ ] `npx @noir-ui/chart init && add line-chart` chạy được trên Next.js và Angular mới tạo.
- [ ] `npx shadcn add https://chart.noir.io.vn/r/react/line-chart.json` chạy được.
- [ ] Website live ở `chart.noir.io.vn` và `chart.hoangntm.cv`, đạt mục 5.4.
- [ ] README, docs và changelog đầy đủ; CI xanh.
