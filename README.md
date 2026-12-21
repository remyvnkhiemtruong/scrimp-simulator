# SHRIMP-SORT MK1 — 3D Virtual Operation Simulator

Mô phỏng vận hành 3D thiết bị phân loại tôm tự động ứng dụng thị giác máy tính (YOLO) kết hợp tính toán nhu cầu bảo quản đá (mô hình cân bằng nhiệt FAO) và dự báo lượng khí Oxi vận chuyển theo tuyến GPS.

## Tính năng chính
- **Bản sao số 3D (Three.js)**: Khung nhôm định hình 2020 (`120 × 40 × 45 cm`), băng tải PU thực phẩm (`15 × 100 cm`) + động cơ DC, phễu nạp inox 304, buồng chụp ảnh Camera NC900 (4K · 120°), 4 servo TowerPro MG996R xoay gạt qua máng dẫn inox, 4 thùng HDPE trên cân Load-cell 20kg + mạch HX711, tủ điện IP65 chứa Arduino Uno R3 + nguồn tổ ong 6V.
- **Camera ảo NC900 Live Feed (PIP)**: Hiển thị khung nhìn trực tiếp từ buồng chụp ảnh kèm khung nhận diện YOLO, độ tin cậy và chiều dài đo (mm).
- **Dự báo vận chuyển bằng GPS & Địa danh (Leaflet + OSM)**: Tìm kiếm địa danh Việt Nam, chấm/kéo ghim A/B trên bản đồ, tự tính tuyến đường bộ, dự báo lượng khí Oxi ($O_2$) cho tôm sống và lượng đá bảo quản ($M_{\text{đá}}$) cho tôm tươi theo mô hình FAO.

## Cài đặt và chạy
```bash
npm install
npm start
```
Mở trình duyệt tại `http://localhost:3000`.
