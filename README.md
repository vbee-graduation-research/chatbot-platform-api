# Chatbot Platform API

Backend sử dụng Express và TypeScript, chạy trên Node.js với ES Modules.

## Yêu cầu

- Git.
- Node.js 24.x và npm đi kèm.

`package.json` khai báo Node.js `>=20`, nhưng các công cụ phát triển trong
`package-lock.json` yêu cầu phiên bản cao hơn: `lint-staged` cần `>=22.22.1` và
ESLint cần `^20.19.0 || ^22.13.0 || >=24`. Dùng Node.js 24.x để đáp ứng đồng thời
các yêu cầu này.

Kiểm tra phiên bản trước khi cài:

```sh
node -v
npm -v
git --version
```

## Lấy mã nguồn và cài đặt lần đầu

```sh
git clone https://github.com/tunguyen41/chatbot-platform-api.git
cd chatbot-platform-api
npm ci
```

`npm ci` cài dependency theo `package-lock.json`. Quá trình cài cũng chạy script
`prepare` để thiết lập Husky cho Git hooks.

## Cập nhật sau khi pull

Tại thư mục gốc dự án, kiểm tra và xử lý các thay đổi cá nhân trước khi pull:

```sh
git status
git pull
npm ci
```

Nếu server đang chạy, dừng bằng `Ctrl + C` trước khi cài lại dependency, sau đó
khởi động lại bằng lệnh bên dưới.

## Chạy khi phát triển

```sh
npm run dev
```

Server tự khởi động lại khi mã nguồn thay đổi. Mặc định server chạy tại
`http://localhost:3000`.

Mở `http://localhost:3000/status` trong trình duyệt để kiểm tra. Phản hồi mong đợi:

```json
{
  "status": "Da set up xong"
}
```

Dừng server bằng `Ctrl + C`.

### Đổi cổng trên PowerShell

```powershell
$env:PORT = "3001"
npm run dev
```

API và các lệnh database đọc `.env` tại thư mục gốc. Biến trong terminal được ưu tiên
hơn `.env`. `dev`, `build`, `typecheck` tự generate Prisma Client.

## Kiểm tra kiểu và build

Kiểm tra TypeScript mà không tạo file JavaScript:

```sh
npm run typecheck
```

Biên dịch vào thư mục `dist` và chạy bản đã build. Chỉ chạy lệnh thứ hai khi build
thành công:

```sh
npm run build
npm start
```

`build` và `typecheck` tự generate Prisma Client trước khi chạy TypeScript.
Không cần kết nối database hoặc `.env` để generate, lint và build.

## Nền tảng Supabase / PostgreSQL

Increment này thêm kết nối và schema MVP gồm `app.workflows`,
`app.workflow_versions`, `app.workflow_runs`, `app.node_types`, `app.models`.
API workflow mặc định vẫn lưu file tại `storage/workflows`. Service đã có contract
repository và chọn backend qua `WORKFLOW_STORAGE=file|postgres`.

Trạng thái increment này: PostgreSQL đã triển khai đầy đủ tạo, đọc và cập nhật
workflow theo revision. `createWorkflow` tạo workflow/v1 nguyên tử; `updateWorkflow`
cập nhật có điều kiện revision và ghi snapshot mới trong cùng transaction để chống
ghi đè đồng thời (200/409). GET `/api/v1/workflows/:wid` trả snapshot mới nhất;
không tìm thấy workflow trả 404. Snapshot giữ nguyên `{title, graph}`, kể cả tọa độ
và dữ liệu mở rộng. Chưa có endpoint xuất config theo revision; không dùng
`?revision=1` trên GET này để kiểm thử đọc bản cũ.

Backend mặc định vẫn là `WORKFLOW_STORAGE=file` cho đến khi nghiệm thu và cắt chuyển.
Không tự fallback sang file khi PostgreSQL lỗi. Giá trị cấu hình sai làm API dừng
khởi động. Backend file giữ nguyên hành vi hiện tại.

Kiểm thử bằng Postman trên DB development đã áp dụng migration:

1. Đặt `WORKFLOW_STORAGE=postgres`, cấu hình `DATABASE_URL`, chạy `npm run dev`.
2. POST `/api/v1/workflows` với `{"title":"Test","graph":{"nodes":[],"edges":[]}}`: 201, `revision: 1`.
3. GET `http://localhost:3000/api/v1/workflows/<id>`: 200, đúng snapshot vừa tạo.
4. Restart API rồi GET lại: dữ liệu không đổi.
5. PUT `/api/v1/workflows/<id>` với `revision: 1`: 200, `revision: 2`.
6. Gửi lại PUT với `revision: 1`: 409, `currentRevision: 2`.
7. Gửi hai PUT đồng thời cùng revision hiện tại: một trả 200, một trả 409; không tạo revision dư.
8. PUT thiếu `graph`: 422, DB không đổi. GET/PUT UUID không tồn tại hoặc sai định dạng: 404.
9. Kiểm tra snapshot cũ và rollback khi ghi snapshot thất bại trực tiếp trên DB development.
10. Chuyển lại `WORKFLOW_STORAGE=file` và restart để kiểm tra regression file.

Chưa xem đây là persistence PostgreSQL hoàn chỉnh. Không dùng dữ liệu production
để tạo fixture hoặc kiểm thử; không cần gọi runtime/model để xác minh repository.

### Cấu hình project development

1. Tạo `.env` từ `.env.example`, điền thông tin từ mục **Connect** của Supabase.
2. `DATABASE_URL` dùng cho Prisma Client của API. Với server Express chạy lâu dài
   trên mạng IPv4, dùng **Session pooler**, cổng `5432`.
3. `DIRECT_URL` dùng cho Prisma Migrate: ưu tiên direct connection; nếu máy không
   có IPv6 thì dùng Session pooler. Không dùng Transaction pooler cổng `6543`
   cho migration. Thêm `schema=app` để bảng lịch sử migration nằm trong schema `app`.
4. Dùng role migration sở hữu schema `app`, có quyền tạo schema/table/index.
   `DATABASE_URL` nên dùng role runtime riêng, không có quyền DDL. Đặt mật khẩu
   role qua giao diện quản trị hoặc công cụ quản lý secret, không lưu trong SQL của repo.
5. Giữ `sslmode=verify-full`. Nếu cần CA của project, cấu hình chứng chỉ tin cậy
   cho máy chạy; không tắt xác minh TLS. URL-encode ký tự đặc biệt trong mật khẩu.

`.env` bị Git bỏ qua. Chỉ `.env.example` chứa placeholder được commit.
Không cần Supabase anon key hay service-role API key: Prisma kết nối PostgreSQL trực tiếp.

Sau khi hoàn tất [quy trình bắt buộc](#quy-trình-bắt-buộc-khi-thay-đổi-database),
áp dụng migration đã review vào **project development**:

```sh
npm run db:validate
npm run db:migrate:deploy
npm run db:migrate:status
```

`migrate deploy` chỉ áp dụng migration có sẵn và không cần shadow database.
Lần chạy thứ hai phải báo không còn migration chờ áp dụng. Không chạy `migrate reset`
trên project đang chứa dữ liệu. Production phải dùng cấu hình riêng và quy trình deploy
được phê duyệt; không dùng dữ liệu production để kiểm thử.

Sau migration, cấp quyền bằng role quản trị cho role runtime đã tạo
(thay `app_runtime` bằng tên role thực tế):

```sql
GRANT USAGE ON SCHEMA app TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.workflows TO app_runtime;
GRANT SELECT, INSERT ON app.workflow_versions TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON app.workflow_runs TO app_runtime;
GRANT SELECT ON app.node_types, app.models TO app_runtime;
```

Schema `app` dành riêng cho backend; không thêm vào **Exposed schemas** của Supabase
Data API và không cấp quyền cho `anon` / `authenticated`. Nếu không dùng Data API,
có thể tắt tính năng này trong project. Cấu hình database không thay thế xác thực
và phân quyền ở API Express.

### Thay đổi schema về sau

`npm run db:generate` tạo client tại `src/generated/prisma` (không commit).
Khi sửa schema, dùng database development riêng và cấu hình
`SHADOW_DATABASE_URL` trỏ tới **database dùng thử khác hoàn toàn** trước khi chạy:

```sh
npm run db:migrate:dev -- --create-only --name describeChange
```

Prisma có thể reset shadow database. Tuyệt đối không dùng cùng database cho
`DIRECT_URL` và `SHADOW_DATABASE_URL`. `--create-only` vẫn cần database development
và shadow database; nếu Prisma yêu cầu reset, dừng lại để kiểm tra nguyên nhân.
Review SQL rồi chạy `npm run db:migrate:dev` trên database development riêng để
kiểm thử trước khi commit. Migration khởi tạo có CHECK constraint viết tay;
phải giữ chúng khi tạo migration sau.

Mỗi version lưu snapshot `{title, graph}` trong JSONB để giữ cả tiêu đề lịch sử,
node, cạnh, tọa độ và thuộc tính mở rộng. Unique `(workflow_id, revision)` chống
trùng version; foreign key ngăn version mồ côi. Việc cập nhật revision và thêm
version trong cùng transaction thuộc increment tích hợp repository tiếp theo.

Prisma CLI/client/adapter được khóa cùng bản `7.10.1`. Hai override gián tiếp
`effect@3.22.1` và `mysql2@3.25.0` vá các cảnh báo của dependency CLI mà không đổi
major Prisma. Xem [advisory Effect](https://github.com/advisories/GHSA-7589-6fvf-x4pw)
và [advisory mysql2](https://github.com/advisories/GHSA-f763-mv98-7rv9).

Tham khảo: [Supabase với Prisma](https://supabase.com/docs/guides/database/prisma),
[kết nối PostgreSQL](https://supabase.com/docs/guides/database/connecting-to-postgres).

### Quy trình bắt buộc khi thay đổi database

Đây là checklist vận hành bắt buộc của repo; npm scripts chưa tự cưỡng chế các
bước backup, review hay phê duyệt. Người triển khai phải ghi lại kết quả trong
phiếu triển khai của nhóm. Không ghi secret hoặc dữ liệu người dùng vào Git/PR.

**1. Xác nhận database đích và lịch sử migration.** Đối chiếu project ref/host,
database, schema và role với môi trường được phép triển khai. Cấu hình môi trường
thực tế có thể ghi đè `.env`; kiểm tra cấu hình hiệu lực, không in connection string.
Chạy `npm run db:migrate:status` và đọc kết quả trước khi chạy deploy. Pending migration
có thể làm lệnh status trả exit code khác 0; phải phân biệt pending dự kiến với lỗi
kết nối, migration thất bại hoặc lịch sử không khớp. Không bỏ qua lỗi tự động.

Migration `20261225000100_initMvp` là bản gộp dành cho database chưa áp dụng hai bản
`20261224000100_workflowFoundation` và `20261225000100_mvpCatalogAndRuns`.
Kiểm tra lịch sử trên từng môi trường; không suy ra database trống chỉ vì máy local
chưa có `.env`. Có thể xác định vị trí bảng lịch sử bằng truy vấn chỉ đọc:

```sql
SELECT current_database(), current_user, current_schema();
SELECT schemaname, tablename
FROM pg_catalog.pg_tables
WHERE tablename = '_prisma_migrations';
```

Nếu lịch sử nằm trong `app`, đọc `migration_name`, `finished_at`, `rolled_back_at`
từ `app._prisma_migrations`. Nếu ở schema khác, kiểm tra đúng bảng đó. Nếu không có
lịch sử nhưng đã có bảng/enum của ứng dụng, cũng dừng: database chưa được xác nhận
là trống. **Nếu một trong hai migration cũ đã chạy, không deploy bản gộp trực tiếp**;
giữ lịch sử cũ hoặc lập kế hoạch baseline/reconcile riêng đã thử trên bản sao.
Không xóa dòng lịch sử hay dùng `resolve --applied` chỉ để bỏ qua lỗi.

**2. Có backup và chứng minh khôi phục được trước khi đổi DB chứa dữ liệu.** Ghi lại
backup ID/thời điểm, commit triển khai, nơi lưu an toàn và người chịu trách nhiệm
khôi phục. Kiểm tra backup/PITR thực sự khả dụng cho project và thời gian cần phục hồi;
không mặc định mọi project Supabase đều có cùng khả năng backup. Với database mới,
ghi nhận chưa có dữ liệu ứng dụng thay cho backup dữ liệu chưa tồn tại.

Khôi phục thử backup vào môi trường cô lập, kiểm tra schema, dữ liệu, lịch sử
migration và quyền kết nối. Một file dump tạo thành công chưa đủ chứng minh restore
thành công. Backup PostgreSQL không thay thế backup file `storage/workflows` của
API hiện tại hoặc nội dung object trong Supabase Storage. Sao lưu các nguồn đó riêng
nếu đang dùng. Không lưu backup vào repository.

**3. Review SQL và thử trên môi trường cô lập.** Khi thêm thay đổi mới, tạo migration
mới; không sửa/đổi tên/xóa migration đã áp dụng. Review đặc biệt `DROP`, `TRUNCATE`,
đổi kiểu, `NOT NULL`, `UNIQUE`, foreign key và `ON DELETE CASCADE`. Kiểm tra dữ liệu
hiện hữu có vi phạm constraint, thời gian khóa bảng và tác động tới phiên bản API
đang chạy. Với thay đổi phá vỡ tương thích: thêm cấu trúc mới, backfill và kiểm chứng,
chuyển ứng dụng sang cấu trúc mới, rồi mới loại bỏ cấu trúc cũ ở lần triển khai sau.

Chạy migration trên DB mới và bản sao dữ liệu đại diện đã khử nhạy cảm; kiểm tra
row count, version/snapshot, quan hệ run, constraint, quyền runtime và khả năng
khôi phục. Chạy deploy lần hai qua Prisma phải báo không còn migration cần áp dụng.
`migrate deploy`/`migrate status` không thay thế kiểm tra schema drift hoặc review SQL
viết tay. Kiểm tra diff schema cùng CHECK/GRANT ngoài Prisma schema khi có nghi ngờ.

**4. Triển khai có kiểm soát.** Chỉ một tiến trình triển khai migration tại một thời
điểm, bằng role migration, trên commit đã review. Chốt người phê duyệt, cửa sổ triển
khai và tiêu chí dừng. Nếu thay đổi ảnh hưởng dữ liệu đang ghi, chặn lượt ghi/run mới
và đợi lượt đang chạy kết thúc trước khi lấy backup cuối cùng và deploy. Timeout HTTP
không chứng minh runtime đã dừng. Chỉ dùng `npm run db:migrate:deploy` ở môi trường
dùng chung/production; không chạy migration mỗi lần API khởi động.

**5. Xác minh trước khi mở lại lưu lượng.** Kiểm tra status thành công, đúng migration,
đúng số bảng/index/constraint; đối chiếu số lượng và mẫu dữ liệu đã ghi nhận trước đó.
Kiểm tra role runtime và các API có liên quan bằng dữ liệu thử trong môi trường phù hợp.
Theo dõi lỗi và thời gian truy vấn. Không báo hoàn thành chỉ vì build hoặc generate
client thành công.

**6. Khi lỗi, dừng triển khai và bảo toàn dữ liệu.** Giữ log đã lọc secret, trạng thái
migration và backup; kiểm tra transaction đã rollback hay còn thay đổi một phần.
Không tự chạy lại, reset hoặc sửa lịch sử. Migration khởi tạo này có `BEGIN/COMMIT`,
nhưng không được giả định mọi migration tương lai đều atomic. Ưu tiên migration sửa
tiếp đã review nếu dữ liệu còn nguyên. `migrate resolve` chỉ điều chỉnh lịch sử,
không hoàn tác SQL; chỉ dùng sau khi đã xác minh trạng thái thực và có kế hoạch sửa.

Nếu cần restore, người phụ trách phê duyệt điểm khôi phục và khoảng dữ liệu có nguy
cơ mất; dừng ghi, giữ bản trạng thái hiện tại, khôi phục trên môi trường cô lập rồi
kiểm chứng và chuyển kết nối theo kế hoạch. Restore bản cũ có thể mất dữ liệu phát
sinh sau backup; phải đối soát/phục hồi phần chênh lệch. Revert commit ứng dụng không
tự rollback database và chỉ dùng được khi ứng dụng cũ còn tương thích với schema.

**Không chạy trên DB chứa dữ liệu cần giữ:** `prisma migrate reset`, `prisma db push
--accept-data-loss`, `prisma db push --force-reset`, hoặc SQL xóa schema/bảng để sửa
lỗi migration. Không dùng `db push` thay cho migration ở môi trường dùng chung.
Shadow database phải độc lập với mọi database có dữ liệu cần giữ.

Tham khảo quy trình: [Prisma squash migration](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/squashing-migrations),
[xử lý migration lỗi](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/patching-and-hotfixing),
[backup Supabase](https://supabase.com/docs/guides/platform/backups).

## Kiểm tra code trước khi commit

```sh
npm run lint
npm run format:check
```

Các lệnh tự sửa code khi cần:

```sh
npm run lint:fix
npm run format
```

- Hook `pre-commit` chạy `lint-staged`: ESLint và Prettier xử lý các file code đã
  stage; Prettier xử lý các file JSON, Markdown và YAML đã stage.
- Hook `commit-msg` kiểm tra thông điệp commit theo Conventional Commits.

Ví dụ thông điệp commit:

```sh
git commit -m "docs: add setup instructions"
```

## Cấu trúc chính

```text
src/
  config/
    database.ts      # Prisma Client dùng DATABASE_URL, kết nối khi được gọi
  controller/
    index.ts         # Nhận request, gọi service và trả response
  error/
    index.ts         # Định nghĩa và xử lý lỗi chung
  log/
    index.ts         # Cấu hình và hàm ghi log
  middleware/
    index.ts         # Xác thực, kiểm tra dữ liệu và bắt lỗi
  models/
    index.ts         # Mô hình và schema dữ liệu
  repo/
    fileWorkflowRepository.ts # File snapshot storage
    postgresWorkflowRepository.ts # PostgreSQL stub
  routes/
    index.ts         # Khai báo endpoint và ánh xạ đến controller
  service/
    workflowService.ts # Lưu và đọc các phiên bản workflow
  types/
    workflow.ts      # Workflow and repository contract
  utils/
    isRecord.ts      # Object guard
  runtimeClient.ts   # Gọi Runtime bên ngoài để thực thi workflow
  server.ts          # Khởi tạo Express, route status và API workflow
.husky/              # Git hooks
prisma/              # Schema và migration PostgreSQL
prisma.config.ts     # Kết nối migration qua DIRECT_URL
package.json         # Dependency và npm scripts
package-lock.json    # Phiên bản dependency đã khóa
tsconfig.json        # Cấu hình TypeScript
dist/                # JavaScript được tạo sau khi build, không commit
```

Các thư mục `controller`, `error`, `log`, `middleware`, `models`, `routes` hiện giữ chỗ bằng `index.ts`. Thay thế hoặc xóa file giữ chỗ khi
triển khai module tương ứng.

API hiện tại chạy qua `src/server.ts`, `src/service/workflowService.ts` và
`src/runtimeClient.ts`. Workflow vẫn được lưu tại `storage/workflows` ở gốc dự án,
cả khi chạy TypeScript lẫn bản build trong `dist`.
`runtimeClient.ts` chỉ là client gọi dịch vụ ngoài; bot engine và worker build
runtime/compiler không thuộc repository này.

File mã nguồn dùng camelCase, ví dụ `workflowService.ts` và `runtimeClient.ts`.
Các file cấu hình giữ tên theo quy ước của công cụ, chẳng hạn
`eslint.config.js` và `commitlint.config.js`.

Khi thêm import giữa các file TypeScript nội bộ, dùng đuôi `.js` để phù hợp với
ES Modules và cấu hình `NodeNext`, ví dụ `import router from './routes/status.js'`.

## Lỗi thường gặp

- **`No inputs were found`**: kiểm tra mã nguồn nằm trong `src` và có đuôi `.ts`.
  Đường dẫn `include` nên là `["src/**/*.ts"]`.
- **`EADDRINUSE`**: cổng đang được sử dụng; dừng tiến trình đang chiếm cổng hoặc
  đặt biến `PORT` sang cổng khác.
- **`EBADENGINE` khi cài package**: kiểm tra lại `node -v` và dùng Node.js 24.x.
- **PowerShell báo `npm.ps1` hoặc `npx.ps1` không được phép chạy**: dùng
  `npm.cmd` thay cho `npm` và `npx.cmd` thay cho `npx`, ví dụ `npm.cmd ci` hoặc
  `npx.cmd --no-install tsx watch src/server.ts`.
- **`npm ci` báo lockfile không khớp**: kiểm tra đã lấy đủ `package.json` và
  `package-lock.json` từ cùng phiên bản mã nguồn. Khi chủ động thay đổi dependency,
  dùng `npm install` và commit cả hai file.
