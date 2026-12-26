# Atlas Study Europe — đăng nhập Google trên Vercel

Bản này giữ nguyên nội dung Dashboard, FAQ, thông tin các trường từ phiên bản Atlas hiện tại. Phần trang đăng nhập bên ngoài hiển thị GPA 8,0+, IELTS 6,5+, ngân sách mục tiêu dưới 500 triệu đồng/năm trước học bổng. Máy chủ chỉ gửi Dashboard sau khi phiên Gmail được xác thực, không chỉ ẩn nội dung bằng CSS/JavaScript. Không có tài khoản mô phỏng hoặc mật khẩu Atlas.

## 1. Tạo Google OAuth Client

1. Vào [Google Cloud Console – Google Auth Platform](https://console.cloud.google.com/auth/overview), tạo/chọn dự án Atlas Study Europe.
2. Trong Branding, đặt tên ứng dụng là Atlas Study Europe, điền email hỗ trợ của bạn và các thông tin Google yêu cầu. Chọn Audience External nếu muốn học sinh ngoài tổ chức đăng nhập. Nếu ứng dụng đang ở chế độ Testing và Google yêu cầu test users, thêm tài khoản người thử nghiệm. Không yêu cầu quyền truy cập Gmail.
3. Vào Clients, chọn Create client, loại Web application.
4. Authorized JavaScript origins: `https://atlaseurope.vercel.app` (luồng này thực hiện ở phía máy chủ; khai báo origin nếu giao diện cho phép).
5. Authorized redirect URIs: `https://atlaseurope.vercel.app/api/callback` — phải giống hệt, không thêm dấu / ở cuối.
6. Lưu Client ID và Client Secret. Không gửi Client Secret cho người khác, không đưa vào GitHub hoặc HTML. Các phạm vi quyền chỉ là openid, email, profile.
7. Nếu Google yêu cầu xác minh tên miền, khai báo và xác minh theo hướng dẫn của Google; chưa thể cam kết mọi cấu hình thương hiệu được chấp nhận trước khi bạn tạo dự án. Hoàn thiện trang chính sách quyền riêng tư theo thông tin vận hành thực tế trước khi mở rộng ra công chúng.

## 2. Cấu hình Environment Variables trên Vercel

Mở dự án **atlaseurope** → Environment Variables, thêm vào Production:

| Name | Value |
|---|---|
| SITE_URL | https://atlaseurope.vercel.app |
| GOOGLE_CLIENT_ID | Client ID Google vừa tạo |
| GOOGLE_CLIENT_SECRET | Client Secret Google vừa tạo |
| SESSION_SECRET | Một chuỗi bí mật ngẫu nhiên 64 ký tự hex hoặc dài hơn |

Tạo SESSION_SECRET trên Terminal của máy Mac: `openssl rand -hex 32`. Sao chép kết quả trực tiếp vào Vercel. Không đăng giá trị này lên repository, không gửi qua chat. Đánh dấu các secret là Sensitive nếu Vercel hỗ trợ. Không sử dụng ví dụ, không đổi secret giữa các lần deploy nếu không muốn tất cả phiên đang hoạt động bị đăng xuất.

## 3. Cập nhật GitHub và deploy

- Giải nén gói này. Upload **nội dung bên trong thư mục Atlas_Vercel_Google_Login** vào thư mục gốc repo đang kết nối với Vercel, không upload cả thư mục lồng bên trong.
- Sao lưu bản hiện tại trước, xóa bản `index.html` cũ và mọi bản HTML chứa dữ liệu trường được đặt trong `public/` hoặc bất kỳ thư mục được phục vụ tĩnh; gói mới có dashboard ở `server/dashboard.html` và chỉ có `public/robots.txt` công khai.
- Trong Project Settings / Build and Deployment, để Framework Preset là Other, Root Directory là gốc repo và không đặt build/output override xung đột với vercel.json. Node.js 22.x được khai báo trong package.json. `vercel.json` chỉ cho phép thư mục public được phục vụ tĩnh, còn hàm /api/page xác thực phiên trước khi gửi dashboard.
- Commit vào main. Vercel sẽ tự triển khai. Nếu đã deploy trước khi thêm env, Redeploy lại sau khi lưu env.
- Dùng đúng địa chỉ production ổn định https://atlaseurope.vercel.app (không dùng URL deployment preview ngẫu nhiên để xác thực, vì cookie và callback gắn với domain).
- Nếu muốn thực sự giới hạn quyền xem dữ liệu, chuyển GitHub sang private nếu đang public, gỡ các bản deployment cũ còn truy cập được, và kiểm tra không còn đường dẫn HTML cũ nào công khai. Bản đã gửi đi hoặc đã được tải xuống trước đây không thể thu hồi. Người dùng đã đăng nhập vẫn có thể xem nguồn và lưu dữ liệu mà họ được phép xem.

## 4. Kiểm tra sau khi triển khai

1. Mở cửa sổ ẩn danh vào https://atlaseurope.vercel.app. Chỉ thấy trang đăng nhập. Kiểm tra /dashboard, /index.html, /api/page cũng chỉ hiện login khi chưa xác thực.
2. Mở /server/dashboard.html; phải trả 404 hoặc không chứa dữ liệu trường. Nếu vẫn thấy dashboard, kiểm tra Output Directory và xóa các tệp tĩnh còn sót trước khi mời người dùng.
3. Chọn Tiếp tục với Google; đăng nhập Gmail đã xác minh. Phải trở về dashboard có tên và nút đăng xuất.
4. Tải lại trang để kiểm tra phiên đăng nhập. Nút Đăng xuất xóa cookie và trở lại trang đăng nhập. Mở một cửa sổ ẩn danh khác để kiểm tra khóa lại.
5. Thử một tài khoản Google không có địa chỉ @gmail.com. Máy chủ từ chối — đây là cách hiểu đúng nghĩa chỉ Gmail cá nhân. Nếu muốn chấp nhận cả Google Workspace (email trường/công ty), cần sửa chính sách.
6. Sau khi xác minh luồng thực tế, chuyển trạng thái ứng dụng Google theo yêu cầu trong Google Auth Platform để người dùng phù hợp đăng nhập được. Gói chưa giới hạn 100 người; đây chưa phải hệ thống đăng ký beta theo số lượng.

## 5. Kiểm tra local (không cần npm install)

Chạy `npm test` (Node.js 22+) để kiểm tra khóa Dashboard, state, xác thực Gmail, cookie và đăng xuất với phản hồi Google mô phỏng.

Chạy `npm start` để xem màn hình đăng nhập ở http://localhost:3000 (chưa có biến môi trường sẽ không đăng nhập được; không có chế độ vượt khóa). Nếu thử OAuth thật ở local, phải tạo/cấu hình client với callback http://localhost:3000/api/callback và SITE_URL=http://localhost:3000. Cấu hình đó chỉ dùng để phát triển, production luôn dùng HTTPS.

## Giới hạn hiện tại

- Chưa có cơ sở dữ liệu ghi nhận lượt đăng ký, danh sách email, lưu trường yêu thích, hoặc giới hạn 100 tài khoản. Phiên đăng nhập được mã hóa, có thời hạn tối đa 7 ngày; không lưu token Google và không đọc Gmail. Để quản trị người dùng, bước tiếp theo là thêm Supabase/DB với chính sách dữ liệu rõ ràng.
- Đã kiểm tra logic bằng bộ kiểm thử tự động (mock Google). Chưa xác minh đăng nhập thật bằng OAuth client của bạn hay deploy trên Vercel. Trình duyệt local không chạy được trong môi trường tạo gói nên chưa xác nhận hiển thị trực quan.
- Bản privacy là thông tin hoạt động của tính năng hiện tại, cần chủ dự án rà soát, bổ sung thông tin liên hệ và các nội dung phù hợp trước khi phát hành.
- Tài liệu: https://developers.google.com/identity/openid-connect/openid-connect ; https://vercel.com/docs/functions/runtimes ; https://vercel.com/docs/builds/configure-a-build .
