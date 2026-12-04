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
  server.ts          # Khởi tạo Express và route GET /status
.husky/              # Git hooks
package.json         # Dependency và npm scripts
package-lock.json    # Phiên bản dependency đã khóa
tsconfig.json        # Cấu hình TypeScript
dist/                # JavaScript được tạo sau khi build, không commit
```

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
