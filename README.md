# Sơ đồ lớp — Quản lý chỗ ngồi (Classroom Seating Planner)

Ứng dụng web **tĩnh, thuần HTML/CSS/JavaScript** (không backend, không framework nặng) để quản lý sơ đồ chỗ ngồi lớp học: kéo thả đổi chỗ, xáo trộn thông minh 7 chế độ, lịch sử hoàn tác có nhãn, nhập/xuất dữ liệu, chia sẻ chỉ xem kèm QR, và hoạt động offline như một PWA.

> Dự án giữ nguyên cách vận hành trên **GitHub Pages**: mở trang là dùng ngay, dữ liệu gốc đọc từ `latest.json`.

![Giao diện desktop](docs/screenshot-desktop.png)

## ✨ Tính năng

### Sơ đồ & bố cục
- Lưới chỗ ngồi tùy chỉnh: **số hàng, số cột, cột lối đi, kích thước bàn** (zoom từ 64–132px).
- Nhiều **loại ô**: bàn học sinh, ghế trống cố định, bàn giáo viên, bảng, cửa, lối đi/khu vực — chọn ô rồi đổi loại trong sidebar.
- Bàn giáo viên / cửa / nhãn lối đi hiển thị phía trên sơ đồ (tùy chỉnh được nhãn khi xuất).
- **Kéo thả** đổi chỗ; hoặc click chọn → click đích để đổi; hoặc dùng drawer "Chuyển chỗ".
- Toàn màn hình + thanh zoom cho máy chiếu/bảng tương tác.

### Học sinh
- Thêm / sửa / xóa học sinh (click ô → drawer chi tiết, hoặc nút Thêm).
- **Tìm kiếm bỏ dấu** (gõ "nguyen van" vẫn ra "Nguyễn Văn"), lọc: đã ghim / trùng tên / chỗ trống.
- **Phát hiện tên trùng** tự động (so sánh không phân biệt hoa-thường-dấu) với cảnh báo ở modal sửa + banner tổng thể.
- Đếm số học sinh, chỗ trống, tỉ lệ lấp đầy.
- **Ghim cố định** học sinh để giữ nguyên vị trí khi xáo trộn.
- Đổi tên lớp trực tiếp trên header.

### Smart Randomize (7 chế độ)
1. Random toàn bộ
2. Random theo hàng
3. Random theo cột
4. Random theo tổ (khối cột giữa các lối đi)
5. Random nhưng giữ học sinh đã ghim
6. Random tránh cặp học sinh cạnh nhau (nhập cặp `Tên A | Tên B`, chạy nhiều lần thử lấy phương án ít vi phạm nhất)
7. Tạo nhiều phương án (1/3/5) để xem trước

Xem trước từng phương án dạng mini-grid, bấm **"Áp dụng phương án này"** để nhận — mọi phương án đều đi qua lịch sử nên **undo/redo vẫn hoạt động**.

### Lịch sử (undo/redo)
- Mỗi thao tác lưu **nhãn rõ ràng**: "Đổi Nguyễn Văn A → Nguyễn Văn B", "Xáo trộn sơ đồ", "Nhập JSON: ten-file.json"…
- `Ctrl/Cmd + Z` hoàn tác, `Ctrl/Cmd + Y` (hoặc `Ctrl+Shift+Z`) làm lại.
- Panel lịch sử (nút đồng hồ trên header) cho phép **quay lại bất kỳ trạng thái nào** trong phiên.
- **Tự động lưu** vào localStorage sau mỗi thay đổi (debounce 300ms) — tắt trang không mất dữ liệu.

### Nhập / xuất
- **Xuất**: JSON (backup đầy đủ), CSV (mở được bằng Excel, có BOM), PNG và PDF A4 ngang (chất lượng cao, có tùy chọn số thứ tự/nhãn), In trực tiếp.
- Ảnh/PDF xuất từ điện thoại giống hệt máy tính (bản clone với kích thước bàn cố định).
- **Nhập** JSON/CSV với:
  - kiểm tra dữ liệu trước khi áp dụng (báo **từng dòng sai** với CSV);
  - tóm tắt nội dung sẽ nhập (bố cục, số chỗ, số học sinh);
  - **backup tự động vào localStorage trước khi nhập**, có nút khôi phục;
  - không bao giờ ghi đè âm thầm — phải bấm "Áp dụng dữ liệu nhập".
- CSV nhận cả dạng có header (`Hàng, Cột, Học sinh`) hoặc một cột tên duy nhất, hiểu được header có/không dấu.

### Chia sẻ & Chỉ xem
- Nút **Chia sẻ** tạo link `…/#v=<dữ liệu nén base64>` chứa toàn bộ sơ đồ — mở trên máy/điện thoại khác không cần server.
- **QR code** quét mở thẳng sơ đồ trên điện thoại.
- Người mở link chỉ **xem**, không sửa được (không lưu vào máy họ, không ảnh hưởng bản gốc).

### PWA
- `manifest.json` + service worker (`sw.js`) cache app shell → **mở được khi mất mạng** sau lần tải đầu.
- Cài đặt lên Android/Windows qua banner "Cài đặt" hoặc menu của trình duyệt.

![Chế độ tối](docs/screenshot-dark.png)

## 🖼 Ảnh giao diện

| Desktop (sáng) | Desktop (tối) | Mobile 390px |
|---|---|---|
| ![Desktop](docs/screenshot-desktop.png) | ![Dark](docs/screenshot-dark.png) | ![Mobile](docs/screenshot-mobile.png) |

## 🚀 Chạy local

Không cần build, không cần cài đặt gì:

```bash
# cách 1: mở thẳng file
double-click index.html

# cách 2 (khuyến nghị, để fetch latest.json hoạt động):
python3 -m http.server 8080
# rồi mở http://localhost:8080
```

## 🌐 Deploy GitHub Pages

1. Push toàn bộ file lên repository (giữ nguyên cấu trúc: `index.html`, `styles.css`, `app.js`, `latest.json`, `manifest.json`, `sw.js`, `icons/`).
2. **Settings → Pages → Source: branch `main`, thư mục `/ (root)` → Save.**
3. Truy cập `https://<user>.github.io/<repo>/`.

Lưu ý PWA trên Pages:
- Service worker dùng đường dẫn **tương đối** (`./sw.js`, `start_url: "./"`) nên repo đặt trong thư mục con vẫn hoạt động.
- Sau khi cập nhật `latest.json`, người dùng cũ nhận bản mới ở lần mở tiếp theo (chiến lược network-first cho dữ liệu).

## 📁 Cấu trúc project

```
├── index.html          # Markup: toolbar nhóm, sidebar, sơ đồ, drawer, các modal
├── styles.css          # Toàn bộ style: theme sáng/tối, responsive, in, export-frame
├── app.js              # Logic (IIFE duy nhất, không global rò rỉ)
├── latest.json         # Dữ liệu gốc của lớp (đọc lúc mở trang)
├── manifest.json       # PWA manifest
├── sw.js               # Service worker (offline cache)
├── icons/
│   ├── icon.svg        # Icon vector
│   ├── icon-192.png    # Icon PWA / apple-touch
│   └── icon-512.png    # Icon PWA (kèm purpose maskable)
└── docs/               # Ảnh chụp cho README
```

## 📄 Định dạng `latest.json`

```json
{
  "title": "10A8",
  "rows": 6,
  "cols": 9,
  "aisleCols": [4],
  "seats": ["Nguyễn Phương Thảo", "", "..."],
  "format": "classroom-layout",
  "exportedAt": "2025-01-01T00:00:00.000Z"
}
```

| Field | Bắt buộc | Ý nghĩa |
|---|---|---|
| `title` | ✓ | Tên lớp (hiển thị Everywhere) |
| `rows`, `cols` | ✓ | Kích thước lưới (1–20) |
| `aisleCols` | ✓ | Chỉ số cột lối đi (0 = cột đầu) |
| `seats` | ✓ | Mảng `rows*cols` phần tử; `""` = chỗ trống |
| `format` | ✗ | Hằng `classroom-layout` (do app xuất) |
| `exportedAt` | ✗ | Thời điểm xuất |
| `deskSize` | ✗ (mới) | Kích thước bàn px (64–132), mặc định 92 |
| `cellTypes` | ✗ (mới) | Mảng loại ô: `desk/blocked/teacher/board/door/walkway`, mặc định `desk` |
| `pinned` | ✗ (mới) | Chỉ số ghim cố định khi xáo trộn |
| `avoidPairs` | ✗ (mới) | `[[Tên A, Tên B], …]` cặp cần tránh cạnh nhau |

**Tương thích ngược:** file cũ thiếu các field mới vẫn đọc được (tự điền default); file mới có thêm field cũ không có thì trình đọc cũ bỏ qua. Ứng dụng còn tự thử file `lastest.json` (tên file lỗi chính tả trong repo cũ) nếu không thấy `latest.json`.

## 🔄 Nhập / Xuất chi tiết

- **Xuất JSON**: nút "Xuất JSON" ở nhóm Lưu/Xuất — tải `so-do-lop-<ten-lop>.json`. Muốn dùng làm dữ liệu gốc, ghi đè `latest.json` trên repo.
- **Xuất CSV**: cột `Số chỗ, Hàng, Cột, Vị trí, Học sinh`, UTF-8 BOM.
- **Xuất PNG/PDF**: hộp thoại tùy chọn (số thứ tự, nhãn lối đi/bàn GV/cửa, footer) rồi tải file khổ A4 ngang.
- **Nhập JSON**: chọn file → xem báo cáo kiểm tra → "Áp dụng dữ liệu nhập". File lỗi được chỉ rõ lỗi gì, không áp dụng.
- **Nhập CSV**: có header `Hàng, Cột, Học sinh` → đặt đúng vị trí; thiếu header → xếp lần lượt vào chỗ trống; dòng sai được liệt kê từng dòng, không chặn các dòng đúng (nhưng phải sửa để áp dụng).
- **Backup**: ngay trước khi nhập, bản hiện tại được lưu vào localStorage — khôi phục bằng nút trong modal Nhập.

## 📱 Hướng dẫn mobile

- Thanh chip trên cùng cuộn ngang; **menu dưới**: Thêm / Xáo trộn / Xuất / Tùy chọn.
- Sơ đồ nhiều cột **cuộn ngang trong khung** (không vỡ layout), có tay cầm zoom nhanh.
- Nhấp một ô → drawer chi tiết dưới cùng; kéo thả hoặc nhấn 2 ô liên tiếp để đổi chỗ.
- Cài PWA (Android/Chrome): menu ⋮ → "Thêm vào màn hình chính" hoặc banner Cài đặt trong app.

## 🧭 Cách sử dụng nhanh

1. Mở trang → dữ liệu lớp hiện ra từ `latest.json` (hoặc bản lưu trên máy nếu bạn đã chỉnh).
2. Sửa bố cục: nhóm **Sơ đồ** → điền hàng/cột/cột lối đi → "Áp dụng bố cục".
3. Thêm/sửa học sinh: nhấp ô trống, hoặc nút **+ Thêm học sinh**.
4. Xáo trộn: **Smart Randomize** → chọn chế độ → "Tạo phương án" → xem trước → "Áp dụng phương án này".
5. Giữ vị trí quan trọng: nhấp học sinh → drawer → **Ghim cố định**.
6. In ấn/chia sẻ: **In** (khổ A4 ngang), **Xuất PNG/PDF**, hoặc **Chia sẻ** link + QR chỉ xem.
7. Sửa sai? `Ctrl+Z` hoặc mở **Lịch sử** để quay lại bất kỳ thời điểm nào.

## ⌨️ Bàn phím (accessibility)

| Phím | Hành động |
|---|---|
| `Tab` | Di chuyển giữa các điều khiển; focus luôn nhìn rõ |
| `←↑→↓` | Di chuyển giữa các ô sơ đồ (bỏ qua lối đi) |
| `Enter` | Mở sửa ô đang focus |
| `Space` | Chọn ô để đổi chỗ |
| `Ctrl/Cmd + Z` / `Y` | Hoàn tác / làm lại |
| `Esc` | Đóng drawer/modal, thoát toàn màn hình, bỏ chọn |

Tất cả nút/icon đều có `aria-label`, modal có focus-trap, chữ/độ tương phản đạt chuẩn ở cả 2 theme.

## 📋 PWA

- Lần đầu mở online: service worker cache toàn bộ app shell.
- Các lần sau: mở tiếp cả khi **mất mạng** (dữ liệu hiện localStorage; seed `latest.json` dùng bản cache nếu không tải được bản mới).
- Cài đặt: Android (Chrome: "Cài đặt ứng dụng"), Windows (Edge/Chrome: biểu tượng cài trên thanh địa chỉ).
- Xóa cache: DevTools → Application → Service Workers → Unregister (hoặc cập nhật phiên bản CACHE_NAME trong `sw.js`).

## 🗒 Changelog

### v3.0 — Nâng cấp lớn "Modern Classroom Management Dashboard"
- UI mới: toolbar 6 nhóm (Sơ đồ / Học sinh / Chỉnh sửa / Xáo trộn / Lưu-Xuất / Cài đặt), thẻ tổng quan lớp, drawer chi tiết học sinh, modal mới cho xáo trộn/nhập/chia sẻ/lịch sử, animation nhẹ, dark mode hoàn chỉnh.
- Smart Randomize 7 chế độ + xem trước nhiều phương án + giữ ghim + tránh cặp cạnh nhau.
- Lịch sử undo/redo có nhãn + jump-to-state + Ctrl+Z/Y + autosave (thay thế undo ẩn trước đây).
- Quản lý học sinh: tìm kiếm bỏ dấu, lọc, phát hiện trùng tên, ghim cố định, drawer chi tiết.
- Bố cục: kích thước bàn, loại ô đặc biệt (bàn GV/bảng/cửa/lối đi/khu vực).
- Nhập JSON/CSV có kiểm tra + báo lỗi từng dòng + backup; xuất JSON/CSV/PNG/PDF/In giữ nguyên từ bản cũ và cải thiện.
- Chế độ View Only + link chia sẻ `#v=` + QR.
- PWA: manifest, service worker, icon, cài được trên Android/Windows.
- Performance: event delegation cho lưới, partial render từng ô, hoạt động tốt với lớp 100 học sinh.
- Accessibility: keyboard nav lưới, focus-trap modal, aria-label đầy đủ.
- Sửa lỗi bản cũ: xuất PNG/PDF từ mobile sai cỡ, mất nhãn cửa; undo không hiện gì; mất lịch sử khi reload.

### v2.x (cũ)
- Lưới kéo thả, dark mode, xuất PNG/PDF bằng html2canvas + jsPDF, tìm kiếm học sinh, in A4 ngang.
