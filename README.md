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
npx --no-install tsx watch src/server.ts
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
npx --no-install tsx watch src/server.ts
```

Biến `PORT` áp dụng cho phiên terminal hiện tại. Server hiện chưa tự đọc file
`.env`, nên không cần tạo file này để chạy dự án.

## Kiểm tra kiểu và build

Kiểm tra TypeScript mà không tạo file JavaScript:

```sh
npx --no-install tsc --noEmit
```

Biên dịch vào thư mục `dist` và chạy bản đã build. Chỉ chạy lệnh thứ hai khi build
thành công:

```sh
npx --no-install tsc --noEmitOnError
node dist/server.js
```

Hiện `package.json` chưa có script `dev`, `build`, `start` hoặc `typecheck`, vì vậy
các hướng dẫn trên gọi trực tiếp công cụ đã cài trong dự án.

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
    database.ts      # Giữ chỗ cho cấu hình và kết nối cơ sở dữ liệu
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
    index.ts         # Truy vấn và thao tác cơ sở dữ liệu
  routes/
    index.ts         # Khai báo endpoint và ánh xạ đến controller
  service/
    workflowService.ts # Lưu và đọc các phiên bản workflow
  types/
    index.ts         # Type và interface TypeScript dùng chung
  utils/
    index.ts         # Hàm tiện ích dùng chung
  runtimeClient.ts   # Gọi Runtime bên ngoài để thực thi workflow
  server.ts          # Khởi tạo Express, route status và API workflow
.husky/              # Git hooks
package.json         # Dependency và npm scripts
package-lock.json    # Phiên bản dependency đã khóa
tsconfig.json        # Cấu hình TypeScript
dist/                # JavaScript được tạo sau khi build, không commit
```

Các thư mục ngoài `service` hiện là cấu trúc giữ chỗ từ nhánh setup, chưa triển khai chức năng.
Git không theo dõi thư mục rỗng nên mỗi thư mục có một file comment (`index.ts`,
riêng `config` dùng `database.ts`). Thay thế hoặc xóa file giữ chỗ khi triển khai
module tương ứng.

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
