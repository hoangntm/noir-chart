Đã review PR #2 tại c1c6be1 bằng codex review --base main (gpt-6.2-sol, high, tier default), chạy độc lập 71/71 test CLI, CLI typecheck và registry:check, đồng thời xác nhận CI 48902726461 và drift 48902726448 đều xanh.
Kết quả từng mục và các lỗi cần xử lý ở dưới.

1. PARTIAL — registry-build.test.ts:85 bắt props riêng của nhánh và any[], nhưng checker mới từ chối union React tương đương hợp đồng
2. FIXED — case-paths.test.ts:49 và kiểm tra trên APFS đều từ chối Group/group và Group/group/child.tsx với mã 4 trước khi ghi
3. PARTIAL — behavior.test.ts:382,401 qua với selector hỗn hợp và @media đơn giản, nhưng marker có thể hỏng và cascade trong @layer vẫn ghi đè override
4. FIXED — cli.integration.test.ts:198 cài lại badge đã bỏ CSS, xóa block badge và giữ block chart-theme
5. FIXED — cli.integration.test.ts:228 kiểm tra @source với nodeLinker: hoisted trong pnpm YAML và styles.css khi npm hoist adapter Angular
6. PARTIAL — project.test.ts:73 kiểm tra package extends qua tsconfig metadata và exports, nhưng baseUrl dùng mẫu ${configDir} bị CLI từ chối trong khi tsc chấp nhận
7. FIXED — behavior.test.ts:419 giữ nguyên file registry xuất hiện hoặc đổi sau lúc lập kế hoạch với mã 4, và link ở files.ts:128 không thay thế đích đã tồn tại
8. FIXED — cli.integration.test.ts:265 xác nhận JSONC giữ comment, dấu phẩy cuối, thứ tự styles và nội dung khi init lại
9. FIXED — cli.integration.test.ts:307 xác nhận --path vẫn cài dependency khi đích mặc định bị file chặn

Blocker và hồi quy

- Blocker — packages/cli/src/index.ts:109,150–151 và packages/cli/src/files.ts:184 — chạy CLI trong PTY, thêm CSS trong khi prompt palette đang chờ rồi trả lời y: CLI thoát 0 và làm mất chỉnh sửa → truyền snapshot lúc đọc vào plan.edit để verify phát hiện thay đổi, áp dụng cùng cách với angular.json
- Blocker — packages/cli/src/styles.ts:331 — CSS hợp lệ có comment cùng dòng với @media hoặc thụt lề trước @media khiến marker mở nằm giữa dòng, init lần đầu thoát 0 rồi lần hai thoát 3 vì marker do chính CLI tạo → chèn cả hai marker trên dòng riêng và test init hai lần qua CLI
- Mục 3 — packages/cli/src/styles.ts:93–113,311–318 — Chromium ở prefers-contrast: more cho thấy màu lime đổi thành màu mặc định red nếu @media ở trong @layer base hoặc lồng ngay dưới :root → đặt palette mặc định ở cascade layer ưu tiên thấp hơn và nhận diện conditional lồng dưới selector
- Hồi quy mục 1 — scripts/typecheck-registry.mjs:170–185 — { kind: "line" } | { kind: "bar" } khớp { kind: "line" | "bar" } ở 491add3 và bị từ chối ở c1c6be1 → so tên, requiredness và any theo từng nhánh, rồi so kiểu được chấp nhận trên toàn union
- Hồi quy mục 6 — packages/cli/src/project.ts:497–503 — package config dùng baseUrl: "${configDir}" và @/* → ./src/* được tsc phân giải tới app, còn CLI báo exit 3 → mở rộng mẫu theo thư mục tsconfig gốc của app theo ngữ nghĩa TypeScript
- Hồi quy mục 7 từ codex review — packages/cli/src/files.ts:125–130 — tạo file giờ phụ thuộc hard link, nên không chạy trên filesystem chỉ hỗ trợ rename như exFAT → dùng thao tác publish không thay thế đích tương thích filesystem hoặc báo rõ trước khi ghi (chưa chạy trực tiếp trên exFAT)

Follow-up

- project.ts:405–415 — package exports dùng điều kiện có phiên bản như types@>=5 chọn nhầm nhánh default so với tsc
- typecheck-registry.mjs:167–171 — bổ sung kiểm tra any trên index signature của kiểu props
- Các điểm ngoài vòng ba từ codex review — launcher Windows chỉ dùng .cmd, fallback hoist cho Yarn Classic, hợp đồng generic và alias className/class, kiểm tra standalone cho Angular

Verdict CHANGES vì các blocker và hồi quy đã tái hiện.
