# Tổng hợp các Workflow Nghiệp vụ đã triển khai trong Dự án

Tài liệu này mô tả toàn bộ **8 luồng nghiệp vụ chính** mà thành viên **Phan Hòa Bảo Khánh** đã trực tiếp thiết kế và xây dựng trong hệ thống **FAMS LMS**, viết theo góc nhìn **nghiệp vụ (Business Flow)**: bài toán thực tế, vai trò tham gia, trình tự xử lý, quy tắc kiểm soát và ngoại lệ.

> Để xem chi tiết kỹ thuật (endpoint, cấu trúc code, danh sách file), có thể đối chiếu thêm:
> - [Workflow Exam trước và sau khi gắn vào Course](./EXAM_STANDALONE_AND_COURSE_WORKFLOW.md)
> - [Module Invitation](./INVITATION_MODULE.md)
> - [Tự đánh giá / Đánh giá chéo](./PEER_REVIEW_WORKFLOW.md)
> - [Hướng dẫn Phase 1–3 Auth Security & Exam Lifecycle](./AUTH_AND_EXAM_PHASE1_3_UPDATE_AND_TEST_GUIDE.md)

---

## Bản đồ tổng thể 8 quy trình nghiệp vụ

```mermaid
flowchart LR
    W1["1. Vòng đời đề thi & Khung giờ"] --> W3["3. Mời thi, Mời theo lớp & Thi ẩn danh"]
    W1 --> W2["2. Gắn đề thi vào Khóa học & Khóa tiến độ"]
    W3 --> W4["4. Làm bài đa lượt & Trả bài yêu cầu sửa"]
    W2 --> W4
    W4 --> W5["5. Thẩm định cờ bất thường (Integrity Review)"]
    W4 --> W6["6. Tự đánh giá & Đánh giá chéo (Peer Review)"]
    W4 --> W7["7. Phúc khảo điểm kèm Bài làm & Vi phạm"]
    W1 -.-> W8["8. Thông báo đa kênh, Email Outbox & Bảo mật phiên"]
    W3 -.-> W8
    W4 -.-> W8
    W6 -.-> W8
    W7 -.-> W8
```

| STT | Quy trình nghiệp vụ | Đối tượng thụ hưởng chính | Giá trị mang lại cho hệ thống |
| :-: | --- | --- | --- |
| **1** | Vòng đời đề thi & Khung giờ thi | Giảng viên, Quản trị viên | Tách rõ giai đoạn soạn nháp, mở thi, khóa nộp mới và lưu trữ; ngăn học viên thi ngoài khung giờ hợp lệ. |
| **2** | Gắn bài thi vào Khóa học & Khóa tiến độ | Giảng viên, Học viên | Đảm bảo học viên hoàn thành bài học tiên quyết trước khi mở bài kiểm tra và tự đồng bộ điểm/chứng chỉ khóa học. |
| **3** | Mời thi đa kênh, Mời theo lớp & Thi ẩn danh | Giảng viên, Học viên, Khách ngoài | Mời hàng loạt học viên trong lớp nhanh gọn hoặc cấp mã truy cập/QR an toàn cho thí sinh chưa có tài khoản. |
| **4** | Làm bài đa lượt & Trả bài yêu cầu sửa | Giảng viên, Học viên | Kiểm soát số lượt thi, khôi phục bài đang làm dở và cho phép giảng viên trả bài sửa có gia hạn trước khi chốt điểm. |
| **5** | Thẩm định cờ bất thường chống gian lận | Giảng viên, Quản trị viên | Giữ nguyên tắc con người ra quyết định cuối cùng trước mọi cảnh báo gian lận, có hồ sơ giải trình minh bạch. |
| **6** | Tự đánh giá & Đánh giá chéo | Giảng viên, Học viên | Thúc đẩy học viên chấm bài cho nhau ẩn danh theo rubric chuẩn mà không làm sai lệch điểm tổng kết chính thức. |
| **7** | Phúc khảo điểm kèm Đối soát bài làm & Vi phạm | Học viên, Giảng viên, Admin | Học viên khiếu nại minh bạch sau khi công bố điểm; giảng viên duyệt công tâm dựa trên bài làm và lịch sử vi phạm. |
| **8** | Thông báo đa kênh, Email Outbox & Bảo mật phiên | Toàn bộ người dùng, Admin | Thông báo đúng kênh/đúng hạn không bị spam, gửi email tin cậy có thử lại, và kiểm soát chặt phiên đăng nhập đa thiết bị. |

---

## 1. Quy trình Quản lý Vòng đời Đề thi & Khung giờ thi

### 1.1. Mục tiêu nghiệp vụ
Trước đây, bài thi chỉ phân biệt bật/tắt đơn giản nên giảng viên khó chuẩn bị đề trước mà không để lộ sớm, hoặc khó khóa nhận lượt mới nhưng vẫn giữ lại dữ liệu điểm để chấm và công bố. Quy trình này chuẩn hóa vòng đời đề thi và ràng buộc thời gian thi.

### 1.2. Vòng đời trạng thái

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Tạo đề mới / Nhân bản đề cũ
    DRAFT --> PUBLISHED: Phát hành (phải có >= 1 câu hỏi active hoặc Question Pool)
    PUBLISHED --> CLOSED: Đóng đề (ngừng nhận lượt mới, vẫn giữ dữ liệu chấm/công bố)
    CLOSED --> PUBLISHED: Mở lại đề khi cần gia hạn kỳ thi
    DRAFT --> ARCHIVED: Lưu trữ
    PUBLISHED --> ARCHIVED: Lưu trữ (chặn nếu còn học viên đang làm bài dở)
    CLOSED --> ARCHIVED: Lưu trữ dài hạn
```

### 1.3. Quy tắc nghiệp vụ
- **Điều kiện phát hành:** Không thể phát hành đề thi trống (chưa có câu hỏi hoạt động hoặc chưa thiết lập Question Pool) và không thể phát hành lại đề đã đưa vào trạng thái **Archived**.
- **Điều kiện lưu trữ:** Hệ thống chặn thao tác đưa vào **Archived** nếu vẫn còn thí sinh đang ở trạng thái chuẩn bị hoặc đang làm bài dở (`NOT_STARTED` / `IN_PROGRESS`), tránh làm gián đoạn bài thi giữa chừng.
- **Ràng buộc khung giờ thi (Schedule Window):**
  - Có thể bỏ trống giờ mở/đóng để mở tự do.
  - Nếu thiết lập khung giờ thì bắt buộc **Giờ mở < Giờ đóng**, và **Thời lượng làm bài không được lớn hơn khoảng thời gian giữa giờ mở và giờ đóng**.
- **Liên kết với chính sách công bố kết quả:** Với chế độ *Công bố sau khi đóng đề*, hệ thống tự mở xem điểm khi đề chuyển sang trạng thái `CLOSED`/`ARCHIVED` hoặc khi đã qua mốc `endTime`.
- **Nhân bản đề thi (Duplicate):** Tạo bản sao mới ở trạng thái `DRAFT`, giữ nguyên cấu hình và sao chép độc lập bộ câu hỏi để chỉnh sửa không làm ảnh hưởng đề gốc.

---

## 2. Quy trình Tích hợp Đề thi vào Khóa học & Khóa tiến độ

*(Xem phân tích song song luồng trước/sau khi gắn vào Course tại [EXAM_STANDALONE_AND_COURSE_WORKFLOW.md](./EXAM_STANDALONE_AND_COURSE_WORKFLOW.md)).*

### 2.1. Mục tiêu nghiệp vụ
Cho phép một bài thi vừa hoạt động **độc lập** (thi đầu vào, sát hạch riêng), vừa có thể gắn vào **lộ trình một Khóa học** để kiểm soát điều kiện tiên quyết trước khi học viên làm bài và đóng góp vào điểm tổng kết / chứng chỉ khóa học.

### 2.2. Các nguyên tắc nghiệp vụ cốt lõi
- **Phân quyền gắn kết:** Giảng viên chỉ được gắn bài thi do mình sở hữu vào những Khóa học mà mình phụ trách giảng dạy (Admin được phép quản lý toàn hệ thống).
- **3 cấp độ gắn kết & quy tắc mở khóa cho học viên:**
  1. **Gắn vào bài học nội dung thường (Video/Text...):** Học viên phải hoàn thành bài học đó mới được mở bài thi.
  2. **Gắn vào bài học dạng Đánh giá (`QUIZ` / `EXAM` / `ASSIGNMENT`):** Học viên phải hoàn thành toàn bộ các bài học đứng trước trong cùng chương để mở bài thi (không cần đánh dấu hoàn thành chính bài đánh giá trước khi làm), đồng thời hệ thống chặn đánh dấu hoàn thành bằng tay để tránh đi tắt.
  3. **Gắn vào Chương (Section) hoặc Bài thi cuối khóa (Final Test cấp Course):** Phải hoàn thành toàn bộ bài học hoạt động trong Chương hoặc toàn bộ bài học hoạt động của Khóa học tương ứng.
- **Kiểm soát trọng số & hoàn thành khóa học:**
  - Tổng trọng số các bài đánh giá trong một Khóa học không được vượt quá **100%** (bài có trọng số `0%` được coi là luyện tập, không ảnh hưởng điểm tổng kết).
  - Trong giai đoạn soạn khóa học, giảng viên có thể gắn dần từng bài dù tổng trọng số chưa đủ 100%; nhưng để khóa học tính điểm tổng kết chính thức, đánh dấu hoàn thành và cấp chứng chỉ thì tổng trọng số phải đạt đúng **100%** và học viên đạt ngưỡng **≥ 5.00/10**.
- **An toàn dữ liệu khi xóa:** Nếu xóa Khóa học, Chương hoặc Bài học, đề thi và toàn bộ lịch sử bài làm của học viên vẫn được giữ nguyên (tự động trở về bài thi độc lập).

---

## 3. Quy trình Mời thi Đa kênh, Mời theo Lớp & Thi ẩn danh

### 3.1. Mục tiêu nghiệp vụ
Giải quyết nhu cầu tổ chức thi cho cả **học viên nội bộ** (quản lý theo danh sách lớp/khóa học) lẫn **ứng viên/khách bên ngoài** chưa có tài khoản trên hệ thống, đảm bảo an toàn mã truy cập và truy vết đầy đủ lịch sử mời thi.

### 3.2. Hai luồng mời thi song song

```mermaid
flowchart TD
    T["Giảng viên mở quản lý lời mời của đề thi"] --> M1["Kênh 1: Học viên có tài khoản"]
    T --> M2["Kênh 2: Thí sinh ẩn danh (chưa có tài khoản)"]

    M1 --> B1["Chọn lẻ từng user hoặc tab By Class (chọn từ danh sách học viên của Khóa học)"]
    B1 --> B2["Hệ thống lọc trùng (idempotent), gắn nguồn COURSE/MANUAL, gửi thông báo + email"]
    B2 --> B3["Học viên xem tại /invitations hoặc chuông thông báo -> Accept hoặc Reject"]
    B3 -- Accept --> B4["Đủ điều kiện mở và bắt đầu làm bài"]
    B3 -- Reject / Hết hạn / Thu hồi --> B5["Không thể vào làm bài"]

    M2 --> G1["Tạo lời mời ẩn danh -> sinh Token, Access Code (8 ký tự) & QR"]
    G1 --> G2["Thí sinh mở trang công khai /anonymous-exam"]
    G2 --> G3["Rate Limiter kiểm tra tối đa 10 lần/phút/IP -> xác thực mã -> nhập Họ tên & Email"]
    G3 --> G4["Cấp phiên thi ẩn danh (AnonymousSession) -> vào làm bài & auto-save mỗi 15s"]
```

### 3.3. Quy tắc nghiệp vụ & Ngoại lệ
- **Xác nhận lời mời trước khi thi:** Nếu một bài thi đã phát sinh danh sách lời mời, học viên nội bộ bắt buộc phải **Chấp nhận (`ACCEPTED`)** lời mời mới được phép bắt đầu làm bài.
- **Mời hàng loạt theo Khóa học (Bulk Invite by Class):** Khi mời nhiều học viên từ một khóa học cùng lúc, những học viên đã có lời mời hợp lệ trước đó sẽ được tự động bỏ qua an toàn (`SKIPPED`) thay vì làm lỗi cả lô; mỗi lời mời lưu rõ nguồn tạo (`COURSE` + `sourceCourseId`).
- **Bảo vệ kênh thi ẩn danh:**
  - Chặn tấn công dò Access Code bằng giới hạn tần suất (tối đa **10 lần thử/phút** theo địa chỉ IP).
  - Không cho phép thí sinh bên ngoài dùng kênh ẩn danh để lách qua bài thi thuộc Khóa học bắt buộc phải ghi danh (`QUIZ` hoặc `FINAL_TEST` cấp khóa học).
  - Tạo phiên làm bài tạm thời tách biệt với hệ thống phân quyền RBAC để guest làm bài, tự lưu nháp mỗi 15 giây và nhận kết quả qua email.
- **Tự động hết hạn & Nhật ký kiểm toán:** Tác vụ chạy định kỳ tự chuyển các lời mời quá hạn sang `EXPIRED`; mọi thao tác tạo, gửi lại, thu hồi, chấp nhận, từ chối đều được ghi nhật ký kiểm toán (`InvitationAuditLog`).

---

## 4. Quy trình Làm bài Đa lượt & Trả bài Yêu cầu sửa

### 4.1. Mục tiêu nghiệp vụ
Đảm bảo tính công bằng khi kiểm soát số lượt làm bài, không làm mất tiến độ khi thí sinh gặp sự cố kết nối, đồng thời hỗ trợ nghiệp vụ **Trả bài để chỉnh sửa (`Return for Revision`)** đối với các bài tập/tự luận cần học viên hoàn thiện trước khi chốt điểm cuối.

### 4.2. Các bước & Quy tắc chính
1. **Trang chuẩn bị trước khi thi (Preparation Overview):**
   - Học viên xem đầy đủ thông số đề (thời lượng, số câu hỏi, điểm đạt, số lượt đã dùng/còn lại, yêu cầu camera/toàn màn hình, lịch sử các lượt trước) mà **không bị tính thời gian và không bị trừ lượt thi**.
2. **Kiểm tra điều kiện khi nhấn Bắt đầu / Tiếp tục:**
   - Nếu đang có lượt dở (`IN_PROGRESS`) hoặc lượt được trả sửa (`RETURNED_FOR_REVISION`), hệ thống cho tiếp tục đúng lượt đó với thời hạn thực tế của lượt.
   - Nếu tạo lượt mới, hệ thống kiểm tra đồng thời: trạng thái `PUBLISHED`, khung giờ `startTime..endTime`, khóa tiến độ khóa học, trạng thái đã `ACCEPTED` lời mời, mật khẩu đề thi và giới hạn `maxAttempts`.
3. **Nộp bài & Hết giờ:**
   - Khi đồng hồ đếm ngược chạm giới hạn (cộng thêm 5 giây ân hạn), bài tự động được khóa và chấm phần trắc nghiệm/lập trình; nếu có câu tự luận, bài chuyển sang trạng thái chờ chấm (`PENDING_REVIEW`), ngược lại chốt `SUBMITTED`.
4. **Luồng Trả bài yêu cầu sửa (`Return for Revision`):**
   - Trong màn hình chấm bài, khi phát hiện bài làm còn thiếu sót hoặc cần bổ sung, giảng viên có thể nhấn **Return for Revision**, **bắt buộc nhập ghi chú yêu cầu chỉnh sửa** và chọn **hạn nộp mới ở tương lai** (mặc định +24 giờ nếu không chọn).
   - Hệ thống chuyển trạng thái lượt thi sang `RETURNED_FOR_REVISION`, cập nhật hạn nộp mới và gửi thông báo tới học viên để vào mở lại chính lượt bài đó, chỉnh sửa và nộp lại.

---

## 5. Quy trình Thẩm định Cờ bất thường Chống gian lận (Human-in-the-Loop)

### 5.1. Mục tiêu nghiệp vụ
Các tín hiệu kỹ thuật (rời tab, mất tập trung cửa sổ, thoát toàn màn hình, thao tác copy/paste/phím tắt DevTools, mở nhiều tab, nộp bài quá nhanh, ảnh/cảnh báo quay đầu từ camera) đôi khi xuất phát từ sự cố mạng hoặc thao tác nhầm. Hệ thống tuân thủ nguyên tắc **không tự động quy kết gian lận hay tự hủy điểm** — quyết định cuối cùng thuộc về giảng viên.

### 5.2. Luồng xử lý nghiệp vụ
1. **Ghi nhận sự kiện trong khi thi:** Khi bài thi bật giám sát chống gian lận, hệ thống ghi nhận toàn bộ nhật ký sự kiện kèm thời điểm, số lần, thời lượng rời màn hình và ảnh chụp đối soát.
2. **Tổng hợp báo cáo Integrity:** Trên màn hình thống kê bài thi (tab *Integrity*), giảng viên xem tổng quan số lượt bị gắn cờ, ngưỡng cấu hình của đề thi và chi tiết dòng thời gian vi phạm của từng lượt làm bài.
3. **Thẩm định & Ra quyết định (Reviewer Disposition):**
   - Mặc định mọi lượt thi ở trạng thái **`UNREVIEWED`** (*Chưa thẩm định*).
   - Giảng viên/Admin xem xét bằng chứng và cập nhật kết luận:
     - **`CLEARED`**: Xóa nghi ngờ / xác nhận hợp lệ (cho phép kèm ghi chú).
     - **`CONFIRMED_VIOLATION`**: Xác nhận có vi phạm quy chế thi (**bắt buộc phải nhập ghi chú giải trình**).
   - Hệ thống lưu vết người thẩm định và thời điểm thẩm định để phục vụ đối soát khi công bố điểm hoặc giải quyết phúc khảo.

---

## 6. Quy trình Tự đánh giá và Đánh giá chéo (`Self & Peer Review`)

### 6.1. Mục tiêu nghiệp vụ
Cho phép học viên tự nhìn lại bài làm của mình hoặc chấm chéo bài làm của các học viên khác trong cùng kỳ thi dựa trên bộ tiêu chí chấm điểm (`Rubric`) để rèn luyện tư duy phản biện, đồng thời giữ nguyên tắc tách bạch khỏi điểm chính thức của giảng viên.

### 6.2. Luồng xử lý & Quy tắc

```mermaid
sequenceDiagram
    actor GV as Giảng viên
    participant SYS as Hệ thống Exam
    actor HV as Học viên (Reviewer / Tác giả)

    GV->>SYS: Bật Self/Peer Review trong cấu hình đề (số reviewer, ẩn danh, xem đáp án mẫu)
    GV->>SYS: Nhấn Assign Reviewers trên màn hình Peer Review
    SYS->>SYS: Ghép ngẫu nhiên từ chính các bài đã nộp (chống tự chấm trùng bài khi Peer, idempotent)
    SYS-->>HV: Gửi thông báo In-App có bài cần đánh giá
    HV->>SYS: Mở /student/reviews, xem bài làm (ẩn tên tác giả nếu bật) & chấm điểm theo tiêu chí Rubric
    HV->>SYS: Nộp phiếu đánh giá (chỉ nộp 1 lần duy nhất, lưu bất biến)
    GV->>SYS: Công bố kết quả bài thi (Publish Results)
    HV->>SYS: Xem phản hồi nhận được tại /student/feedback
```

- **Tách bạch điểm số:** Điểm từ tự đánh giá và đánh giá chéo lưu riêng hoàn toàn, **không ghi đè điểm chính thức của lượt thi** và **không làm thay đổi điểm Khóa học**.
- **Ẩn danh & Bảo mật đáp án:** Nếu bật chế độ ẩn danh, danh tính người viết bài được che khỏi người chấm chéo; cấu hình cho xem đáp án mẫu do giảng viên chủ động kiểm soát và khóa chỉnh sửa khi đề đã phát sinh bài làm.
- **Nhất quán & Kiểm toán:** Mỗi phân công chỉ được nộp đúng **1 lần**, chạy phân công lại không tạo trùng bản ghi, và mọi bước phân công/nộp phiếu đều ghi nhận vào nhật ký `ExamReviewAuditLog`.

---

## 7. Quy trình Phúc khảo Điểm kèm Đối soát Bài làm & Dấu hiệu vi phạm

### 7.1. Mục tiêu nghiệp vụ
Cung cấp kênh khiếu nại điểm chính thức, minh bạch cho học viên sau kỳ thi, đồng thời giúp giảng viên tiết kiệm thời gian đối chiếu nhờ hiển thị ngay **bài làm chi tiết** và **lịch sử vi phạm chống gian lận** trong cùng một phiên xét duyệt.

### 7.2. Luồng xử lý & Quy tắc kiểm soát

```mermaid
flowchart TD
    A["Học viên xem điểm đã Publish tại /student/scores"] --> B["Gửi yêu cầu phúc khảo (lý do bắt buộc + điểm đề nghị)"]
    B --> C{"Kiểm tra điều kiện hợp lệ"}
    C -- Bài chưa chấm hoặc kết quả còn Ẩn --> ERR["Từ chối tạo đơn & giải thích rõ"]
    C -- Đã có đơn trước đó cho lượt thi này --> ERR
    C -- Hợp lệ --> D["Tạo đơn PENDING -> Gửi Email + Thông báo cho Admin/Giảng viên"]
    D --> E["Giảng viên mở /exams/appeals -> Mở Appeal Review Dialog"]
    E --> F["Xem đủ 3 tab:<br/>1) Đơn phúc khảo<br/>2) Chi tiết bài làm (đáp án đúng/chọn)<br/>3) Dấu hiệu vi phạm Integrity (kèm badge cảnh báo)"]
    F --> G{"Quyết định của Giảng viên"}
    G -- REJECT --> H["Bắt buộc nhập lý do từ chối -> Chốt REJECTED -> Thông báo + Email Học viên"]
    G -- APPROVE --> I["Giữ điểm cũ hoặc nhập điểm mới trong [0 .. maxScore] -> Chốt APPROVED"]
    I --> J["Lưu lịch sử điều chỉnh bất biến ScoreAppealAdjustment -> Thông báo + Email Học viên"]
```

- **Ngăn khiếu nại trước khi công bố điểm:** Chỉ các lượt thi đã có điểm chấm (`finalScore != null`) và kỳ thi đang ở trạng thái đã **Publish** với chính sách hiển thị công khai mới được gửi phúc khảo.
- **Một đơn / một lượt thi:** Tránh học viên gửi spam nhiều đơn trùng cho cùng một lượt làm bài.
- **Kiểm soát điểm sau điều chỉnh:** Điểm mới (nếu có điều chỉnh) không được âm và không vượt quá điểm tối đa gốc của lượt thi; mọi quyết định chấp nhận đều lưu vào bảng lịch sử điều chỉnh điểm để truy vết ai sửa, sửa khi nào, từ bao nhiêu sang bao nhiêu và vì lý do gì.

---

## 8. Quy trình Thông báo Đa kênh, Trung tâm Email & Bảo mật Phiên đăng nhập

### 8.1. Hệ thống Thông báo Đa kênh & Trung tâm Email (`Communications Center`)
1. **Quản lý tùy chọn & Chính sách cấp Tenant:**
   - Thông báo toàn hệ thống chia thành **5 danh mục**: `EXAMS`, `COURSES`, `PROJECTS`, `CLASSES`, `SYSTEM`.
   - Người dùng có thể tự bật/tắt kênh **In-App** hoặc **Email** cho từng danh mục tại `/notifications`.
   - Quản trị viên tại `/communications/policies` có thể **khóa cứng kênh bắt buộc** (*Lock In-App* / *Lock Email*) cho các thông báo quan trọng (như lịch thi, kết quả, học vụ) và đặt **thời gian chờ chống gửi trùng (`Cooldown`)**. Mọi thay đổi đều ghi vết kiểm toán.
2. **Mẫu Email nhiều phiên bản & Chống XSS:**
   - Quản trị viên tạo/chỉnh sửa mẫu email (`/communications/email-templates`); mỗi lần cập nhật tự động tăng phiên bản để truy vết mẫu nào đã dùng cho đợt gửi nào, và tự lọc sạch mã HTML độc hại trước khi xem trước hoặc gửi đi.
3. **Hàng đợi Email Outbox & Nhắc lịch tự động:**
   - Giáo viên/Admin soạn và gửi email theo lớp hoặc danh sách (`/communications/email-compose`), hệ thống dùng **`Idempotency-Key`** đảm bảo bấm lặp không gửi trùng email.
   - Tác vụ nền gửi email từ hàng đợi Outbox; nếu gặp sự cố SMTP tạm thời sẽ tự thử lại theo lịch lùi dần (**1 phút → 5 phút → 15 phút**, tối đa **3 lần**), đồng thời tự che mật khẩu/token nếu có trong thông báo lỗi trước khi lưu lịch sử (`/communications/email-history`).
   - Ngoài các sự kiện từ Exam (mời thi, công bố điểm, trả bài sửa, phúc khảo), tác vụ nền tự động rà soát các buổi học sắp diễn ra trong **24 giờ tới** để nhắc nhở học viên đúng hạn (chống gửi lặp trong 12 giờ).

### 8.2. Bảo mật Tài khoản & Quản lý Phiên đăng nhập
- **Kiểm soát đa thiết bị:** Mỗi lần đăng nhập tạo một `session_id` riêng biệt gắn vào token; mỗi tài khoản giới hạn tối đa **5 phiên hoạt động đồng thời** (đăng nhập thêm trên thiết bị thứ 6 tự động thu hồi phiên cũ nhất).
- **Chủ động tự bảo vệ của người dùng (`/account/security`):** Người dùng xem danh sách các thiết bị đang mở phiên (IP, trình duyệt, thời gian hoạt động gần nhất), tự thu hồi lẻ từng thiết bị, bấm **Đăng xuất các thiết bị khác**, hoặc đổi mật khẩu (kèm tùy chọn thu hồi ngay các phiên còn lại).
- **Can thiệp khẩn cấp của Quản trị viên & Chặn đồng bộ:**
  - Khi tài khoản hoặc Tenant bị khóa, hệ thống chặn ngay ở mọi cổng (đăng nhập mật khẩu, Google SSO, làm mới token và từng request API) — sửa triệt để tình trạng Google SSO tự mở khóa nhầm tài khoản đã bị vô hiệu hóa.
  - Admin có thể cưỡng chế thu hồi toàn bộ phiên của bất kỳ user nào và tra cứu **Nhật ký kiểm toán bảo mật** (`LOGIN_SUCCESS`, `LOGIN_FAILED`, `PASSWORD_CHANGED`, `SESSION_REVOKED`, `FORCED_LOGOUT_BY_ADMIN`…).
