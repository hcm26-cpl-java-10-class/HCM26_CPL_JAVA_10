# Workflow Exam trước và sau khi gắn vào Course (UI, Frontend API & Backend)

Tài liệu này mô tả chi tiết luồng hoạt động của phân hệ **Assessment / Exam** trong hai trạng thái:

1. **Chưa gắn vào Course (Standalone Exam)** — dùng độc lập như kỳ thi/kiểm tra riêng hoặc thi qua lời mời/Access Code.
2. **Đã gắn vào Course (Course-Linked Exam)** — gắn ở cấp **Course**, **Section** hoặc **Lesson**, chịu ràng buộc quyền ghi danh, khóa tiến độ học tập, trọng số điểm và điều kiện hoàn thành khóa học.

Tài liệu đối chiếu trực tiếp với mã nguồn hiện tại của dự án; các đặc tả chi tiết hơn về chính sách điểm có thể xem thêm tại [Course Management ↔ Assessment Management](./course-assessment-integration-v1.md).

---

## Tổng quan so sánh hai chế độ

| Tiêu chí | Exam chưa gắn Course (Standalone) | Exam đã gắn Course (Course-Linked) |
| --- | --- | --- |
| Trường liên kết trong DB (`exam`) | `course_id = null`, `section_id = null`, `lesson_id = null` | Có ít nhất `course_id != null`; có thể kèm `section_id`, `lesson_id` |
| Ràng buộc quyền sửa/gắn của Giáo viên | Chủ sở hữu đề thi (`createdBy`) hoặc `ADMIN` | Ngoài quyền sở hữu đề thi, Giáo viên còn phải là giảng viên phụ trách Course (`course.instructorUser`) |
| Hiển thị phía Học viên | Hiện tại `/student/exams` và trang mời thi (`/invitations`, `/anonymous-exam`) | Hiện ở cả `/student/exams`, chi tiết khóa học `/courses/:id` và màn hình học `/enrollments/:id/learn` |
| Khóa tiến độ học tập (`ExamProgressLockService`) | **Không khóa** theo bài học | **Kiểm tra hoàn thành bài học** trước khi cho mở/bắt đầu bài thi (đặc biệt với bài gắn Lesson, Section hoặc Final Test cấp Course) |
| Bắt buộc ghi danh Course (`requiresCourseEnrollment`) | Không kiểm tra ghi danh Course | Bắt buộc đã ghi danh Course đối với `QUIZ` và `FINAL_TEST` gắn toàn khóa (`course != null`, `section == null`, `lesson == null`) |
| Khớp loại bài học (`matches`) | Không áp dụng | Khi gắn vào Assessment Lesson (`QUIZ`, `EXAM`, `ASSIGNMENT`): `QUIZ` ↔ `QUIZ`, `ASSIGNMENT` ↔ `ASSIGNMENT`, `EXAM` ↔ `MIDTERM` / `FINAL_TEST` |
| Ảnh hưởng đến hoàn thành Course / Chứng chỉ | Không ảnh hưởng | Tự động đánh dấu hoàn thành Assessment Lesson khi đã chấm & công bố điểm; đóng góp điểm theo `courseWeight` vào `overallScore` và điều kiện cấp chứng chỉ |

---

## 1. Luồng giao diện (UI Workflow)

### 1.1. Khi Exam CHƯA add vào Course (Standalone Exam)

```mermaid
flowchart TD
    A["Admin / Teacher vào /exams"] --> B["Nhấn Create Exam"]
    B --> C["Nhập Title, Duration, Status, Schedule, Category...<br/>Mục Course (optional) để 'Not linked to a course'"]
    C --> D["Mở /exams/:examId/questions để thêm câu hỏi / cấu hình Pool"]
    D --> E["Header hoặc /exams/:examId/edit: thấy nút cảnh báo 'Not linked to a course'<br/>Nhấn Publish (nếu đang DRAFT)"]
    E --> F["/exams/:examId/invitations: Mời học viên / Tạo link ẩn danh"]
    F --> G["Student vào /student/exams hoặc /invitations hoặc /anonymous-exam"]
    G --> H["/student/exams/:examId/prepare<br/>Không kiểm tra tiến độ Course"]
    H --> I["Nhấn Start assessment -> /student/exams/:examId/take"]
    I --> J["Nộp bài -> Tự chấm / Chấm thủ công -> /student/exams/attempts/:attemptId/review"]
```

#### A. Luồng của Admin / Giáo viên

1. **Tạo bài thi (`/exams`):**
   - Trên trang danh sách dạng thẻ (**Exams & Assessments**), nhấn **Create Exam**.
   - Trong modal cấu hình (`ExamConfigFields` + `ExamLinkFields`), điền các thông tin đề thi và giữ nguyên mục **Course (optional)** ở giá trị mặc định **`Not linked to a course`** (`courseId = ""`). Cột thông tin `Course` trên thẻ bài thi hiển thị `—`.
   - Có thể lọc danh sách theo ô tìm kiếm, bộ lọc **Category**, **Course** (`All courses`) hoặc tạo từ **Use Template** (`/exams/templates`) / **Import**.
2. **Soạn câu hỏi & quản lý vòng đời (`/exams/:examId`):**
   - Mở chi tiết bài thi: header hiển thị nút badge cảnh báo màu vàng **`Not linked to a course`** (nhấn vào sẽ chuyển nhanh sang tab **Edit** `/exams/:examId/edit` nếu sau này muốn gắn Course).
   - Tab **Questions** (`/exams/:examId/questions`): thêm câu hỏi từ ngân hàng, sinh câu hỏi AI hoặc cấu hình Question Pool.
   - Tab **Edit** (`/exams/:examId/edit`): cấu hình khung giờ (`startTime`, `endTime`), mật khẩu truy cập (`accessCode`), chống gian lận, đánh giá chéo, chế độ công bố điểm (`IMMEDIATE`, `MANUAL_RELEASE`, `AFTER_EXAM_CLOSED`).
   - Thanh thao tác trên header cho phép chuyển trạng thái **`DRAFT` → `PUBLISHED` → `CLOSED` → `ARCHIVED`**, hoặc **Duplicate** / **Save as Template**.
3. **Phát hành & mời thi (`/exams/:examId/invitations`):**
   - Vì bài thi không thuộc một Course bắt buộc ghi danh, giáo viên có thể mở tự do cho học viên (`PUBLISHED`) hoặc gửi lời mời đích danh / tạo lời mời ẩn danh để thí sinh ngoài hệ thống làm bài qua `/anonymous-exam` với Access Code / QR.

#### B. Luồng của Học viên / Thí sinh

1. **Khám phá & chuẩn bị (`/student/exams` hoặc `/anonymous-exam`):**
   - Trên **My Exam Schedule** (`/student/exams`), bài thi đã `PUBLISHED` không hiển thị nhãn `Course › Section › Lesson` và **không bị khóa tiến độ** (hiển thị badge **Open** nếu đang mở theo lịch/lượt thi).
   - Thí sinh nhấn **View assessment** để sang `/student/exams/:examId/prepare` (hoặc nhập Access Code tại `/anonymous-exam`).
2. **Làm bài & xem kết quả:**
   - Nhấn **Start assessment** (nhập mật khẩu đề thi nếu có), hệ thống chuyển sang `/student/exams/:examId/take`.
   - Khi nộp bài: nút quay lại hiển thị **Back to Exam Schedule** (hoặc **Back to Invitations**). Sau khi có kết quả theo `resultVisibility`, học viên xem lại bài tại `/student/exams/attempts/:attemptId/review` hoặc `/student/scores`.

---

### 1.2. Khi Exam ĐÃ add vào Course (Course-Linked Exam)

Một bài thi có thể được gắn vào Course theo **3 cách trên giao diện** và liên kết ở **3 cấp độ**:
- **Cấp Course (toàn khóa):** `courseId != null`, `sectionId = null`, `lessonId = null` (thường dùng cho `FINAL_TEST`).
- **Cấp Section (chương):** `courseId != null`, `sectionId != null`, `lessonId = null` (thường dùng cho `QUIZ`, `ASSIGNMENT`, `MIDTERM`).
- **Cấp Lesson (bài học):** `courseId != null`, `sectionId != null`, `lessonId != null` (gắn vào bài học nội dung thường hoặc gắn đồng bộ 1–1 với Assessment Lesson loại `QUIZ` / `EXAM` / `ASSIGNMENT`).

```mermaid
flowchart TD
    subgraph GV["Giáo viên / Admin: 3 cách gắn Exam vào Course"]
        C1["Cách 1: Form Create/Edit Exam (/exams, /exams/:id/edit)<br/>Chọn Course -> Section -> Lesson + Weight (%)"]
        C2["Cách 2: /exams/curriculum?courseId=X<br/>Gắn vào Lesson ('Add quiz'), Section ('Add section assessment')<br/>hoặc Whole Course ('Add final exam') qua LinkExamModal"]
        C3["Cách 3: /curriculum (Quản lý bài học)<br/>Thêm Lesson loại QUIZ/EXAM/ASSIGNMENT<br/>qua AssessmentLessonDialog (tạo đồng thời Lesson + Exam)"]
    end

    C1 --> P["CourseAssessmentPanel (/courses/:id & /exams/curriculum)<br/>Kiểm tra Plan Ready (tổng Weight = 100%)"]
    C2 --> P
    C3 --> P

    subgraph HV["Học viên: Luồng làm bài & tính tiến độ"]
        S1["/courses/:id: Xem đề cương có các bài đánh giá<br/>(ẩn câu hỏi, đáp án, mật khẩu)"]
        S2["/enrollments/:id/learn hoặc /student/exams<br/>Hiển thị Open hoặc Locked + lý do khóa"]
        S3{"Đã hoàn thành bài học tiên quyết?"}
        S4["Chặn mở bài thi (nút khóa + thông báo số bài còn lại)"]
        S5["/student/exams/:examId/prepare (hoặc nhúng ngay trong Lesson)<br/>-> Start -> /take -> Submit"]
        S6["Khi đã chấm & Publish điểm:<br/>Tự động completed Assessment Lesson + cập nhật điểm Course + cấp Certificate"]
    end

    P --> S1 --> S2 --> S3
    S3 -- Chưa --> S4
    S3 -- Rồi --> S5 --> S6
```

#### A. Luồng cấu hình của Admin / Giáo viên

1. **Cách 1 — Gắn trực tiếp trong form Exam (`/exams` hoặc `/exams/:examId/edit`):**
   - Trong `ExamLinkFields`, người dùng chọn lần lượt **Course** → **Section** → **Lesson** (cascading dropdown: chọn Course xong mới chọn được Section, chọn Section xong mới chọn được Lesson; chọn Lesson sẽ tự suy ra Section & Course).
   - Đồng thời giao diện hiển thị ngay tổng trọng số đã phân bổ hiện tại của Course (`Saved course allocation: X/100%`) và ô nhập **Course grade weight (%)** (`0` = bài luyện tập, tổng các bài gắn vào Course không vượt quá `100%`).
   - Khi mở từ `/exams/:examId`, phần header thay badge vàng thành chuỗi đường dẫn `Course Name › Section Title › Lesson Title`. Nếu mở từ khóa học, nút quay lại giữ ngữ cảnh `?returnTo=...` để quay về đúng trang khóa học/curriculum.
2. **Cách 2 — Trang Curriculum Assessment Mapping (`/exams/curriculum`):**
   - Nếu chưa truyền `?courseId=...`, UI hiển thị lưới danh sách Course để tìm và chọn.
   - Khi đã chọn Course, trang hiển thị khối **CourseAssessmentPanel** ở trên cùng và cây **Sections → Lessons** ở dưới:
     - **Ở từng Lesson:** nếu chưa có bài thi → nút **`Add quiz`** mở `LinkExamModal` (chỉ lọc các bài `QUIZ`); nếu đã gắn → hiển thị thẻ liên kết tới `/exams/:examId` kèm nút **Unlink**.
     - **Ở từng Section:** mục **Section-Level Assessments** có nút **`Add section assessment`** mở `LinkExamModal` (cho chọn bài thi của giáo viên hiện tại chưa gắn hoặc đang thuộc chính Course này).
     - **Ở cuối trang (cấp Course):** khối **Final exam** có nút **`Add final exam`** mở `LinkExamModal` (chỉ lọc `FINAL_TEST`).
3. **Cách 3 — Tạo mới Lesson đánh giá từ Curriculum khóa học (`/curriculum`):**
   - Khi giảng viên thêm mới một Lesson thuộc loại `QUIZ`, `EXAM` hoặc `ASSIGNMENT`, `LessonFormModal` chuyển sang `AssessmentLessonDialog` dùng chung `ExamConfigFields` (ẩn phần chọn Course vì Course/Section lấy theo ngữ cảnh) để tạo đồng thời Lesson và Exam chỉ trong 1 thao tác.
4. **Quản lý trọng số & bảng điểm khóa học (`CourseAssessmentPanel` tại `/courses/:id` và `/exams/curriculum`):**
   - Hiển thị tổng trọng số (`X% / 100%`), trạng thái kế hoạch (`Ready` hoặc `Plan incomplete` + danh sách lỗi: bài chưa đặt weight, tổng khác `100%`, bài có weight > 0 nhưng chưa active hoặc chưa có câu hỏi active, hoặc Assessment Lesson chưa gắn Exam khớp loại).
   - Cho phép bấm **Edit weights** → chỉnh sửa nhanh trọng số từng bài → **Save weights**, hoặc bấm **View learner grades** (`/courses/:courseId/grades`) để xem bảng điểm tổng hợp học viên.

#### B. Luồng trải nghiệm của Học viên

1. **Trên trang chi tiết khóa học (`/courses/:id`):**
   - Học viên (kể cả trước khi ghi danh) xem được tên bài đánh giá, loại, trọng số, thời lượng tại từng Lesson / Section / khối cuối khóa trong đề cương khóa học; dữ liệu câu hỏi, đáp án đúng và mật khẩu đề thi không được trả ra tại đây.
2. **Trên trang học tập (`/enrollments/:id/learn` — `CourseLearningPage`) và `/student/exams`:**
   - Sidebar mục lục học tập kết hợp danh sách Lesson và Exam theo thứ tự (`learningCurriculum`).
   - Hệ thống hiển thị trạng thái **Locked** kèm lý do cụ thể nếu học viên chưa hoàn thành điều kiện mở khóa:
     - **Gắn vào Assessment Lesson (`QUIZ` / `EXAM` / `ASSIGNMENT`):** phải hoàn thành toàn bộ các Lesson active **đứng trước** trong cùng Section (không cần đánh dấu hoàn thành chính Assessment Lesson đó).
     - **Gắn vào Lesson nội dung thường (Video/Text/...):** phải hoàn thành chính Lesson đó.
     - **Gắn vào Section (`sectionId != null`, `lessonId == null`):** phải hoàn thành toàn bộ Lesson active trong Section đó.
     - **Final Test cấp Course (`category == FINAL_TEST`, `sectionId == null`, `lessonId == null`):** phải hoàn thành **tất cả** Lesson active trong toàn Course.
   - Nếu chọn trực tiếp Assessment Lesson trong `CourseLearningPage`, giao diện **nhúng trực tiếp** `AssessmentPreparationContent` ngay trong khung nội dung bài học (hoặc điều hướng sang `/student/exams/:examId/prepare?returnTo=/enrollments/:id/learn...`).
   - Học viên **không thể tự tick hoàn thành** Assessment Lesson bằng tay; bài học đó chỉ tự động chuyển sang hoàn thành sau khi học viên làm bài, có điểm chấm đầy đủ (`SUBMITTED`/`EXPIRED` với `finalScore != null`) và kết quả đã được công bố. Khi hoàn tất đủ Lesson active và đạt điểm tổng kết khóa học $\ge 5.00/10$ (trên kế hoạch 100%), hệ thống cấp chứng chỉ và gửi thông báo hoàn thành khóa học.

---

## 2. Cách Frontend gọi Backend (FE → BE Flow)

Frontend cấu hình Axios với `baseURL` trỏ vào `/api` (trong `frontend/src/api/axios.ts`), gọi qua `examApi` (`frontend/src/api/features/exam.api.ts`), module hàm trong `frontend/src/api/exam.api.ts`, và các API khóa học/tiến độ.

### 2.1. Luồng gọi API khi Exam CHƯA gắn Course (Standalone)

| Bước nghiệp vụ | Nơi gọi ở Frontend | API Backend được gọi | Ghi chú luồng dữ liệu |
| --- | --- | --- | --- |
| Tải danh sách bài thi GV/Admin | `pages/management/exam/index.tsx` (`examApi.getPage`) | `GET /api/exams?page=0&size=9&sort=...` | Kèm filter `title`, `category`; không truyền `courseId` thì trả cả bài chưa gắn Course |
| Tạo Exam độc lập | `pages/management/exam/index.tsx` (`examApi.create`) | `POST /api/exams` | Payload từ `buildExamRequest`: `courseId: null, sectionId: null, lessonId: null` |
| Xem chi tiết & chỉnh sửa cấu hình | `ExamDetailPage.tsx`, `ExamEditPanel.tsx` | `GET /api/exams/{id}`, `PUT /api/exams/{id}` | Khi `courseId/sectionId/lessonId` đều `null` → gỡ liên kết hoặc giữ standalone |
| Thêm/xóa câu hỏi, Pool | `ExamQuestionsPanel.tsx` | `POST /api/exams/{id}/questions`, `DELETE /api/exams/{id}/questions/{questionId}`, `/pool-config` | Cho phép khi chưa có `ExamAttempt` (hoặc chỉnh Pool theo phiên bản) |
| Chuyển trạng thái vòng đời | `ExamDetailPage.tsx` | `POST /api/exams/{id}/publish` (`/close`, `/archive`, `/duplicate`) | `duplicate` xóa liên kết Course ở bản sao trong `ExamServiceImpl.duplicate` |
| Danh sách bài thi Student | `StudentExamList.tsx` (`fetchAllExams` + `getMyExamAttempts`) | `GET /api/exams/learner?page=...&size=100&isActive=true&status=PUBLISHED` & `GET /api/exams/my-attempts` | Bài standalone có `courseId == null` nên FE không cần gọi `/courses/{id}/exams` để kiểm tra khóa |
| Xem tổng quan trước khi thi | `StudentExamPreparationPage.tsx` (`getExamPreparation`) | `GET /api/exams/{examId}/preparation` | Không tạo attempt; kiểm tra câu hỏi hợp lệ, lịch mở, lời mời, số lượt còn lại |
| Bắt đầu / tiếp tục lượt thi | `StudentExamPreparationPage.tsx` (`startOrResumeExam`) | `POST /api/exams/{examId}/attempt` (`?password=...`) | Tạo mới hoặc trả về `IN_PROGRESS`/`RETURNED_FOR_REVISION` hiện có; điều hướng sang `/take` |
| Tải đề đang làm, lưu nháp, nộp bài | `StudentExamTakingPage.tsx` | `GET /api/exams/{examId}/attempt/current`, `PUT /api/exams/attempts/{attemptId}/answers`, `POST /api/exams/attempts/{attemptId}/submit` | `/attempt/current` chỉ đọc/resume lượt đang mở, không bao giờ tự tạo lượt mới |
| Xem lại bài làm | `ExamReviewPage.tsx` (`getAttemptReview`) | `GET /api/exams/attempts/{attemptId}/review` | Hiển thị điểm/đáp án theo `ResultVisibility` và `showAnswersAfterExam` |
| Thi ẩn danh (Guest ngoài hệ thống) | `AnonymousExamTakingPage.tsx` | `POST /api/exams/anonymous/session`, `POST /api/exams/anonymous/attempt`, `PUT .../answers`, `POST .../submit` | Dùng Access Token của lời mời ẩn danh + `AnonymousSession` |

### 2.2. Luồng gọi API khi Exam ĐÃ gắn vào Course

#### Phía Giáo viên / Admin (Gắn bài thi & cấu hình kế hoạch điểm)

1. **Lấy tùy chọn dropdown `Course → Section → Lesson` trong `ExamLinkFields`:**
   - `examApi.getLinkCourses()` → `GET /api/exams/link-options/courses` *(chỉ trả Course mà user đang đăng nhập giảng dạy; Admin thấy tất cả)*.
   - `examApi.getLinkSections(courseId)` → `GET /api/exams/link-options/courses/{courseId}/sections`.
   - `examApi.getLinkLessons(sectionId)` → `GET /api/exams/link-options/sections/{sectionId}/lessons`.
   - Đồng thời `ExamLinkFields` gọi `examApi.listByCourse(courseId)` → `GET /api/courses/{courseId}/exams` để tính `Saved course allocation` (tổng `%` trọng số hiện tại).
2. **Gắn / Gỡ qua trang Curriculum Mapping (`ExamCurriculumPage` & `LinkExamModal`):**
   - `examApi.listByCourse(courseId)` → `GET /api/courses/{courseId}/exams`.
   - `examApi.getAvailableExamsForCourse(courseId)` → `GET /api/courses/{courseId}/exams/available` *(chỉ trả các bài thi của giảng viên đó chưa gắn Course khác)*.
   - `examApi.linkToCurriculum(courseId, examId, { sectionId?, lessonId? })` → `PUT /api/courses/{courseId}/exams/{examId}/link`.
   - `examApi.unlinkFromCurriculum(courseId, examId, unlinkFromCourse)` → `DELETE /api/courses/{courseId}/exams/{examId}/link?unlinkFromCourse=false|true`.
3. **Tạo đồng bộ Lesson + Exam (`AssessmentLessonDialog`):**
   - `api.post("/lessons/with-assessment", { lesson, assessment })` → `POST /api/lessons/with-assessment` *(lưu cả Lesson lẫn Exam có sẵn `courseId`, `sectionId`, `lessonId` trong cùng 1 transaction)*.
4. **Cấu hình trọng số & theo dõi kết quả Course (`CourseAssessmentPanel`):**
   - `api.get("/courses/{courseId}/assessment-plan")` → `GET /api/courses/{courseId}/assessment-plan` *(tổng weight, `ready`, `issues`)*.
   - `api.put("/courses/{courseId}/exam-weights", updates)` → `PUT /api/courses/{courseId}/exam-weights`.
   - Trang `/courses/:id/grades` (`CourseLearnerGradesPage`) gọi `GET /api/courses/{courseId}/assessment-results`.

#### Phía Học viên (Kiểm tra khóa, làm bài & đồng bộ hoàn thành)

1. **Lấy trạng thái khóa/mở theo khóa học:**
   - Tại `CourseLearningPage`: gọi `progressApi.getByEnrollment(enrollmentId)` + `examApi.listByCourse(courseId)` (`GET /api/courses/{courseId}/exams`). Backend tự tính trường `locked` và `lockReason` trên từng `CourseExamDTO` cho học viên.
   - Tại `StudentExamList`: sau khi `GET /api/exams/learner` trả danh sách bài thi, FE gom các `courseId` khác `null` và gọi `examApi.listByCourse(courseId)` cho từng khóa (ngoài ra backend cũng cung cấp `GET /api/exams/my-locks` trả về map `examId -> reason`).
2. **Kiểm tra điều kiện trước & bắt đầu thi:**
   - FE gọi `GET /api/exams/{examId}/preparation` và `POST /api/exams/{examId}/attempt`. Nếu chưa hoàn thành bài học tiên quyết hoặc chưa ghi danh Course, Backend trả `403 AccessDeniedException` kèm `lockReason` để UI hiển thị nguyên nhân.
3. **Đồng bộ cache sau khi nộp bài hoặc hoàn thành bài học:**
   - Trong `CourseLearningPage.tsx`: khi đánh dấu hoàn thành một Lesson thường (`progressApi.setCompleted`), `onSuccess` tự động `invalidateQueries` cho `["course-exams"]` và `["student-exam-locks"]` để bài thi đang khóa mở khóa ngay trên UI.
   - Trong `StudentExamTakingPage.tsx`: khi `submitExamAttempt` thành công, `onSuccess` invalidate cả `["lesson-progress"]`, `["course-exams"]`, `["exam-preparation", examId]`, `["student-exam-attempts"]` và `["my-exam-scores"]` để tiến độ Lesson và trạng thái khóa học cập nhật đồng bộ.

---

## 3. Các file Backend liên quan & Cơ chế xử lý

### 3.1. Nhóm Core Exam (`system/exam/core/`)

| File | Vai trò chính |
| --- | --- |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/core/domain/Exam.java` | Entity `exam`; giữ 3 khóa ngoại tùy chọn `course_id`, `section_id`, `lesson_id` với `@OnDelete(action = OnDeleteAction.SET_NULL)` và trường `courseWeight` (`precision = 5, scale = 2`). |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/core/domain/ExamRepository.java` | Chứa query `findByCourseLink(courseId, sectionId, lessonId, activeOnly)` và `lockForAttemptStart(examId)`. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/core/controller/ExamController.java` | REST `/api/exams`: CRUD bài thi, thêm/sửa/xóa câu hỏi, `publish`, `close`, `archive`, `duplicate`, tổng quan lời mời. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/core/service/ExamServiceImpl.java` | Xử lý CRUD `Exam`; trong `beforeCreate` và `beforeUpdate` gọi `courseLinkService.apply(...)` và `courseLinkService.validateWeight(...)`; quản lý trạng thái `publishExam`/`closeExam`/`archiveExam`. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/core/mapper/ExamMapper.java` | Map `courseId`/`courseName`, `sectionId`/`sectionTitle`, `lessonId`/`lessonTitle`, `courseWeight`; chỉ trả `accessCode` cho user có quyền `EXAM_UPDATE`. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/core/dto/ExamFilter.java` | Hỗ trợ lọc danh sách `/api/exams` theo `title`, `category`, `courseId`, `sectionId`, `lessonId`. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/core/service/ExamConfigValidator.java` | Kiểm tra ràng buộc cấu hình bài thi (`startTime < endTime`, `durationMinutes`, điểm đỗ/tối đa, lịch thi). |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/core/service/ExamAccessGuard.java` | Phân tách phạm vi sở hữu (`OWNER_SCOPED` đối với giáo viên tạo đề vs `ADMIN`). |

### 3.2. Nhóm Course ↔ Exam Linking & Progress Lock (`system/exam/courselink/`)

| File | Vai trò chính |
| --- | --- |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/courselink/controller/CourseExamController.java` | Cung cấp các endpoint gắn/gỡ/đọc bài thi theo Course/Section/Lesson (`/api/courses/{courseId}/exams`, `/link`, `/available`, `/exam-weights`, `/sections/{id}/exams`, `/lessons/{id}/exams`, `/exams/link-options/...`). |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/courselink/service/ExamCourseLinkService.java` | `apply(...)`: tự suy luận `section`/`course` từ `lessonId` hoặc `sectionId`, kiểm tra nhất quán cây thư mục, gọi `checkCanLink` (GV chỉ gắn vào Course mình dạy), kiểm tra `validateLessonCategory` và `validateWeight` (tổng trọng số Course ≤ 100%). Xử lý `linkExam`, `unlinkExam`, `updateWeights`, `availableExams`, `courseOptions`/`sectionOptions`/`lessonOptions`. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/courselink/service/ExamProgressLockService.java` | Đánh giá trạng thái khóa/mở (`LockState`) và bảo vệ phía server qua `assertUnlocked` & `assertCanViewAssessment`. Quy tắc khóa phụ thuộc vào vị trí gắn: (1) `isCourseFinal` (`FINAL_TEST` gắn toàn Course) yêu cầu xong mọi Lesson active của Course; (2) gắn `Lesson` thường yêu cầu xong Lesson đó; (3) gắn Assessment Lesson yêu cầu xong các Lesson active đứng trước trong cùng Section; (4) gắn `Section` yêu cầu xong mọi Lesson active trong Section. Kiểm tra `requiresCourseEnrollment` cho `QUIZ` và `FINAL_TEST` gắn toàn khóa. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/courselink/dto/CourseExamDTO.java` | DTO trả về cho danh sách bài thi theo Course, chứa thêm `locked` và `lockReason`. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/courselink/dto/ExamLinkOptionDTO.java` | DTO cặp `(id, title)` cho dropdown chọn Course / Section / Lesson. |

### 3.3. Nhóm Attempt & Anonymous Taking (`system/exam/attempt/` & `system/exam/invitation/`)

| File | Vai trò chính |
| --- | --- |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/attempt/controller/ExamAttemptController.java` | REST `/api/exams/learner`, `/{examId}/preparation`, `/{examId}/attempt`, `/{examId}/attempt/current`, `/my-attempts`, `/my-locks`, `/attempts/{id}/review|answers|submit`. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/attempt/service/ExamAttemptService.java` | Trong `preparation(...)`: gọi `progressLockService.assertCanViewAssessment` (nếu chưa từng làm), `progressLockService.assertUnlocked` và `ensureInvitationAccepted` để trả `canStart` / `unavailableReason` mà không làm tiêu tốn lượt. Trong `startOrResumeInternal(...)`: khóa bi quan bản ghi `exam`, kiểm tra `assertUnlocked`, lời mời, mật khẩu, hạn lượt thi rồi tạo snapshot câu hỏi. Trong `findLockedExamReasons(...)`: tổng hợp lý do khóa cho `GET /api/exams/my-locks`. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/invitation/controller/AnonymousAccessController.java` & `service/AnonymousExamService.java` | Cho phép thí sinh ẩn danh vào thi bằng Access Code cho bài standalone; với bài `requiresCourseEnrollment == true` vẫn bị `ExamAttemptService` chặn bởi `progressLockService.assertUnlocked` nếu không hợp lệ. |

### 3.4. Nhóm tích hợp phía Course Management, Lesson, Progress & Result (`system/demo/` & `system/exam/result/`)

| File | Vai trò chính |
| --- | --- |
| `backend/src/main/java/com/example/starter_project_2025/system/demo/lesson/AssessmentLessonController.java` | `POST /api/lessons/with-assessment`: tạo Lesson (`QUIZ`/`EXAM`/`ASSIGNMENT`) và Exam gắn sẵn `courseId`, `sectionId`, `lessonId` trong 1 transaction; kiểm tra khớp category trước khi lưu. |
| `backend/src/main/java/com/example/starter_project_2025/system/demo/course/CourseAssessmentController.java` | `GET /api/courses/{id}/assessment-plan` và `GET /api/courses/{id}/assessment-results` phục vụ `CourseAssessmentPanel` và trang điểm học viên của Course. |
| `backend/src/main/java/com/example/starter_project_2025/system/demo/course/CourseAssessmentService.java` | Xác nhận tính sẵn sàng của kế hoạch đánh giá (`plan`: tổng weight = 100%, không thiếu weight/câu hỏi, mọi Assessment Lesson đã gắn Exam khớp loại), tính điểm tổng kết khóa học (`calculate` / `calculatePublished`), ngưỡng đỗ `5.00/10`, hàm `lessonFinished(lesson, studentId)` và `canComplete(courseId, studentId)`. |
| `backend/src/main/java/com/example/starter_project_2025/system/demo/course/CourseAssessmentCompletionService.java` | Tự động đánh dấu hoàn thành Assessment Lesson khi `grades.lessonFinished(...)` đạt điều kiện; khi tất cả Lesson active hoàn thành và `grades.canComplete(...)` đúng → tự động cấp chứng chỉ và tạo thông báo hoàn thành khóa học. |
| `backend/src/main/java/com/example/starter_project_2025/system/demo/progress/LessonProgressService.java` | `getProgress(...)` gọi `completion.refresh(enrollment)` mỗi lần tải trang học; `setCompleted(...)` chặn học viên tự đánh dấu hoàn thành tay một Assessment Lesson nếu chưa hoàn thành bài thi & công bố điểm (`HTTP 409`). |
| `backend/src/main/java/com/example/starter_project_2025/system/demo/lesson/CourseCatalogService.java` | Đưa metadata an toàn của các bài thi đang gắn vào chi tiết Course public (`/courses/:id`) cho học viên xem đề cương trước khi ghi danh. |
| `backend/src/main/java/com/example/starter_project_2025/system/exam/result/service/ExamResultPublicationService.java` & `system/exam/gradebook/GradebookService.java` | Khi giảng viên công bố kết quả bài thi (`publishResults`) hoặc lưu bảng điểm khóa học (`GradebookService`), gọi `completion.refreshCourse(courseId)` để đồng bộ tiến độ Lesson và chứng chỉ cho toàn bộ học viên trong Course. |

---

## 4. Điểm lưu ý quan trọng khi kiểm thử / bảo trì

1. **Quản trị gắn/gỡ an toàn:** Xóa Course, Section hoặc Lesson trong DB sẽ tự động set `course_id` / `section_id` / `lesson_id` trên `exam` về `NULL` (`ON DELETE SET NULL`), **không làm mất đề thi hay lịch sử bài làm** — bài thi tự chuyển về trạng thái Standalone.
2. **Bảo mật hai lớp (Defense in Depth):** Dù Frontend hiển thị trạng thái `Locked` hoặc ẩn nút ở `/student/exams` và `/enrollments/:id/learn`, mọi điều kiện ghi danh (`assertCanViewAssessment`) và mở khóa tiến độ (`assertUnlocked`) đều được kiểm tra lại ở Backend trong `ExamAttemptService` và `LessonProgressService`.
3. **Kế hoạch điểm chưa hoàn chỉnh không chặn làm bài:** Tác giả có thể gắn bài thi vào Course khi tổng `courseWeight` chưa đủ 100% (chỉ chặn nếu tổng vượt > 100%). Học viên vẫn làm bài thi hợp lệ bình thường; chỉ việc tính điểm tổng kết cuối khóa, đánh dấu hoàn thành khóa học và cấp chứng chỉ mới yêu cầu kế hoạch đạt đủ 100%.
