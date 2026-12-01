# Đặc tả và kế hoạch triển khai: Voice-to-Exam AI Copilot

> **Trạng thái:** Phương án đề xuất để thống nhất trước khi lập trình, không phải chức năng đã triển khai. Mục tiêu là giúp Admin/Teacher nói hoặc nhập mô tả, duyệt lại cấu hình và câu hỏi AI, sau đó chủ động lưu một đề nháp. Không tự tạo hoặc công bố đề chỉ từ giọng nói.

## 1. Phạm vi và nguyên tắc

- Hỗ trợ **cả ghi âm và nhập văn bản**; không bắt buộc dùng micro. Ưu tiên bản ghi `MediaRecorder` gửi lên backend, thay vì phụ thuộc hoàn toàn vào `SpeechRecognition`. Không cam kết nhận diện tiếng Việt hoặc thời gian phản hồi cố định trước khi thử thực tế.
- Người dùng được sửa transcript, cấu hình đề và từng câu hỏi trước khi lưu. AI chỉ gợi ý; thông tin không rõ phải được đánh dấu để người dùng xác nhận, không được biến suy đoán thành sự thật.
- Sau xác nhận, lưu **Exam theo trạng thái người dùng chọn (mặc định `PUBLISHED`, như form thủ công)** và chọn câu hỏi từ kho theo tiêu chí, trong cùng một transaction. AI không tạo câu hỏi. Câu hỏi là tùy chọn; đề không có câu hỏi vẫn được lưu như form thủ công.
- Giữ nguyên tạo đề thủ công, AI Question Generator cũ, contract API cũ, phân quyền và dữ liệu hiện có. Không thêm role, không xóa dữ liệu để xử lý lỗi.
- Không tự động gửi dữ liệu nhạy cảm, thông tin xác thực, source code hoặc nội dung đề bảo mật sang dịch vụ bên ngoài. Chỉ gửi nội dung được phép sau khi thông báo rõ và người dùng xác nhận; nếu không đáp ứng điều kiện bảo mật thì không gửi.

## 2. Hiện trạng cần tôn trọng

| Thành phần | Thực tế trong code |
|---|---|
| [AI Generator controller](../../backend/src/main/java/com/example/starter_project_2025/system/exam/ai/AiQuestionGeneratorController.java) | Có `/status`, `/extract-document`, `/generate`, `/regenerate-single`, `/commit-to-exam`; chưa có nhận audio hoặc phân tích cấu hình đề. `/status` chỉ kiểm tra bật cấu hình và key không rỗng, không chứng minh kết nối Gemini thành công. |
| [AI Generator service](../../backend/src/main/java/com/example/starter_project_2025/system/exam/ai/AiQuestionGeneratorService.java) | Sinh câu hỏi từ prompt/document, có fallback được đánh dấu; tổng số câu mỗi lần sinh từ 1 đến 30. Luồng `commitToExam` hiện đặt `points = 1`, nên không thể hứa giữ điểm khác 1 nếu chỉ gọi nguyên trạng. |
| [AI Generator DTO](../../backend/src/main/java/com/example/starter_project_2025/system/exam/ai/AiQuestionGeneratorDTO.java) | Một `QuestionTypeRequestItem` có `type`, `count`, `difficulty`, `points`; `topic` và `language` thuộc `GenerateRequest`, không thuộc từng item. Danh sách item chưa được gắn validation lồng nhau để có thể mặc định tin vào các annotation của item. |
| [Exam DTO](../../backend/src/main/java/com/example/starter_project_2025/system/exam/core/dto/ExamDTO.java) | Dùng `category`, không dùng `examCategory`; không có trường `description`. `courseId`, `sectionId`, `lessonId` là liên kết thực tế. Không thêm cột hoặc trả trường giả vờ được lưu. |
| [Exam type policy](../../backend/src/main/java/com/example/starter_project_2025/system/exam/core/service/ExamTypePolicy.java) | Loại câu hỏi được phép phụ thuộc `examType`; backend phải kiểm tra lại cả khi sinh không có `examId` và khi lưu. |
| [Course link service](../../backend/src/main/java/com/example/starter_project_2025/system/exam/courselink/service/ExamCourseLinkService.java) | Đã có danh sách course được phép liên kết và kiểm tra Teacher là giảng viên phụ trách. Cần kiểm tra lại khi lưu, không tin `courseId` từ AI/frontend. |
| [Form tạo Exam](../../frontend/src/pages/management/exam/index.tsx) và [examConfig](../../frontend/src/pages/management/exam/examConfig.ts) | Đã có form và validation; trạng thái mặc định là `PUBLISHED`. Flow AI dùng cùng mặc định này. |
| [AI Generator dialog](../../frontend/src/pages/management/exam/components/AiQuestionGeneratorDialog.tsx) | Đã có màn hình xem, chọn, sửa và tạo lại câu hỏi; hiện luồng commit dùng `examId`. Cần tách/tái sử dụng phần preview cho flow mới mà không làm hỏng cách dùng hiện tại. |
| [Cấu hình AI](../../backend/src/main/java/com/example/starter_project_2025/system/exam/ai/AiGradingProperties.java) | Có `app.ai.*` và client Gemini text hiện hữu. Gửi audio/structured schema cần bổ sung xử lý; phải kiểm tra model, key, hạn mức và kết nối thực tế. |

## 3. Luồng đề xuất

### 3.1. Nhập yêu cầu và phân tích

1. Tại form tạo Exam, người dùng chọn **Tạo nhanh bằng AI**. Flow cũ vẫn có thể dùng độc lập.
2. Người dùng nhập văn bản hoặc chủ động ghi âm; hiển thị thông báo nội dung sẽ được gửi tới dịch vụ AI, chỉ gửi sau khi xác nhận. Nút micro, chỉ báo ghi âm và nhãn AI dùng màu đơn sắc theo [AGENTS.md](../../AGENTS.md).
3. Với audio, backend trả transcript và bản gợi ý; với text, backend phân tích văn bản đã nhập. Transcript luôn hiển thị để kiểm tra. Nếu người dùng sửa transcript sau phân tích, đánh dấu gợi ý cũ không còn đồng bộ và yêu cầu **phân tích lại** trước khi áp dụng.
4. Hiển thị các giá trị đã nhận dạng, gợi ý và còn thiếu. Nguồn/trạng thái do AI trả về chỉ là **gợi ý chưa xác minh**; không suy ra độ tin cậy tuyệt đối. Trường còn thiếu có thể để trống và yêu cầu người dùng chọn.

### 3.2. Duyệt cấu hình và câu hỏi

1. Điền gợi ý vào các trường hỗ trợ của form, nhưng không ghi đè các trường người dùng đã sửa mà không có xác nhận. Form AI dùng component `ExamConfigFields` chung với form Create Exam thủ công (Basic, course link, Attempts, Scoring, Results, Anti-cheat, Self/Peer review), nên người dùng kiểm tra và chỉnh đầy đủ các mục đó trước khi lưu. Nút mở dialog là **Create with AI**; dialog cho phép nhập bằng giọng nói hoặc văn bản. **AI không sinh câu hỏi mới:** sau khi Analyze, dialog hiện 3 dòng tiêu chí (Trắc nghiệm, Tự luận, Code) gồm số câu và độ khó (Any/Easy/Medium/Hard); loại không được phép theo `examType` có số câu = 0 và bị khóa, đổi `examType` trong form sẽ mở khóa. Server chọn ngẫu nhiên câu hỏi đang hoạt động trong kho khớp tiêu chí. Nút lưu là **Create Exam**. Câu hỏi là tùy chọn: có thể tạo đề không có câu hỏi, giống luồng thủ công; đề Published chưa có câu hỏi vẫn được lưu. Giá trị mặc định khi prompt không nêu: thời lượng 60 phút; category và định dạng đề để trống; số câu mỗi loại = 0; độ khó Any; trạng thái Published. Ngày mở/đóng thi chỉ điền khi prompt nêu rõ (Gemini đọc theo giờ hiện tại để hiểu "ngày mai"), không thì để trống. Khi có khoảng mở/đóng, thời lượng bằng độ dài khoảng nếu prompt không nêu, và được giảm xuống bằng khoảng nếu prompt nêu dài hơn. Chế độ fallback (không có Gemini) không suy định dạng đề và không nhận diện ngày giờ. Sau khi lưu, dialog đóng, hiện toast "Exam created successfully" và ở lại trang Assessment như form thủ công. Nút Create Exam chỉ bị khóa khi đang lưu hoặc chưa có title, giống form thủ công; khi bấm, các lỗi còn lại được tô đỏ tại field và toast hiện lỗi đầu tiên. Lỗi trả về từ backend (`exam.<field>`) được tô đỏ đúng field tương ứng.
2. Nếu tên khóa học không khớp duy nhất trong danh sách được phép, không tự chọn; để người dùng chọn. Backend có thể đối chiếu tên trong phạm vi hợp lệ, không cần gửi toàn bộ danh sách khóa học cho AI.
3. Dùng endpoint preview mới nhận `examType` cùng `GenerateRequest`, kiểm tra tương thích ở backend rồi gọi lại logic sinh hiện có với `examId` rỗng; câu hỏi **chưa lưu**. Hiển thị rõ Gemini hay fallback.
4. Tái sử dụng preview hiện có để chọn, sửa, tạo lại hoặc bỏ câu hỏi; kiểm tra lại câu hỏi, đáp án, rubric/code và trọng số. Cho quay lại sửa cấu hình; nếu dữ liệu cấu hình làm kết quả cũ không còn phù hợp, yêu cầu sinh lại hoặc xác nhận rõ kết quả hiện tại.
5. Người dùng chọn **Create Exam**. Sau thành công đóng dialog, hiện toast và ở lại trang Assessment như form thủ công; câu hỏi có thể thêm sau trên trang đề.

### 3.3. Thất bại và thử lại

- Gemini thiếu key, timeout, lỗi quota, JSON sai, bị từ chối hoặc audio không đọc được: báo lỗi rõ, giữ transcript và form để sửa/thử lại; không tạo Exam. Không giả làm kết quả AI thành công.
- Nếu logic generate trả fallback theo hành vi cũ, hiển thị nhãn và thông báo của backend, cho người dùng quyết định có tiếp tục dùng câu hỏi mẫu hay không.
- Nếu lưu thất bại trước commit: rollback toàn bộ Exam/câu hỏi mới; giữ nội dung trên giao diện. Không gọi Gemini bên trong transaction database.
- Nếu mất kết nối sau khi bấm lưu: dùng cùng idempotency key để tra lại/thử lại, không tạo đề thứ hai. Trong lúc chờ, khóa thao tác lặp nhưng **không coi nút bị khóa là đủ** để chống trùng trên backend.

## 4. Hợp đồng API đề xuất

Các tên dưới đây là hợp đồng cho flow mới, không đổi endpoint hiện tại. Không đưa key Gemini ra frontend.

| Endpoint | Đầu vào | Kết quả / tác dụng |
|---|---|---|
| `POST /api/exams/ai-generator/suggest-exam` | JSON chứa transcript/văn bản. | Trả gợi ý có cấu trúc; không ghi database. |
| `POST /api/exams/ai-generator/suggest-exam/audio` | `multipart/form-data` chứa file audio. | Nhận dạng transcript và trả cùng cấu trúc gợi ý; không ghi database. |
| `POST /api/exams/ai-generator/voice/transcribe` | `multipart/form-data`: `audio`. Gemini tự nhận diện ngôn ngữ (Việt/Anh trộn), không có bộ chọn ngôn ngữ. | Triển khai thực tế: chỉ nhận dạng giọng nói thành `{transcript}`; người dùng kiểm tra/sửa trước khi phân tích. |
| `POST /api/exams/ai-generator/voice/suggest` | JSON `{transcript}` (chỉ văn bản). | Triển khai thực tế: trả gợi ý có cấu trúc (có fallback heuristic); không ghi database. |
| `POST /api/exams/ai-generator/voice/save-draft` | `X-Idempotency-Key` + `{exam, picks, topic}`. `exam` có cùng cấu trúc `ExamDTO` như form Create Exam thủ công; `picks` là tiêu chí `{type, count, difficulty|null}` theo loại. | Triển khai thực tế: `exam` được validate bằng `ExamDTO` (nhóm `OnCreate`) và lưu qua `ExamService.create`. Server chọn câu từ kho bằng `QuestionRepository.findBankCandidates` (câu đang hoạt động, không phải bản sao của đề, không do AI sinh cho đề) và truyền `questionIds` cho `ExamService.create`, nên áp dụng đúng quy tắc chép câu của form thủ công. Thiếu câu theo tiêu chí thì từ chối, không lưu đề thiếu. |
| (MVP) không có endpoint preview riêng | Dialog không gọi endpoint sinh câu hỏi. | AI không sinh câu hỏi mới trong luồng này. |
| `POST /api/exams/ai-generator/create-draft-with-questions` | Cấu hình Exam đã duyệt, câu hỏi đã chọn và `X-Idempotency-Key`. | Chưa triển khai; luồng hiện tại dùng `voice/save-draft` với tiêu chí chọn từ kho. |

Ví dụ response gợi ý, không phải `ExamDTO` để lưu trực tiếp:

```json
{
  "transcript": "Tạo đề Java 45 phút, 10 câu trắc nghiệm",
  "examSuggestion": {
    "title": "Bài kiểm tra Java",
    "durationMinutes": 45,
    "examType": "MULTIPLE_CHOICE",
    "category": null
  },
  "generationSuggestion": {
    "topic": "Java",
    "language": "vi",
    "requests": [
      { "type": "MULTIPLE_CHOICE", "count": 10, "difficulty": null, "points": 1 }
    ]
  },
  "fieldSources": {
    "examSuggestion.title": "AI_SUGGESTED",
    "examSuggestion.durationMinutes": "AI_EXTRACTED",
    "examSuggestion.examType": "AI_EXTRACTED",
    "examSuggestion.category": "MISSING",
    "generationSuggestion.requests[0].difficulty": "MISSING",
    "generationSuggestion.requests[0].points": "AI_SUGGESTED"
  },
  "courseMention": null
}
```

- `fieldSources` chỉ mô tả theo AI; tất cả trường có thể sửa và phải validate. Giá trị mặc định như `points = 1` phải được đánh dấu; không tự xác định `category`, định dạng đề, quyền, trạng thái công bố hoặc cấu hình bảo mật khi người dùng chưa nêu. Lịch thi (`startTime`/`endTime`) chỉ điền khi prompt nêu rõ, và kết thúc phải sau lúc bắt đầu.
- Không trả `description` như trường Exam được lưu. Nếu cần mô tả về sau thì phải thống nhất nghiệp vụ, model và migration riêng.
- `courseMention` chỉ là tên nhắc tới, không phải ID có thẩm quyền. Nếu cần gợi ý course, backend đối chiếu trong phạm vi được phép và yêu cầu xác nhận; không chọn khi mơ hồ/không tìm thấy.
- Dùng schema JSON phù hợp model để giảm lỗi định dạng, nhưng vẫn kiểm tra schema, enum, độ dài, giá trị null, quan hệ giữa các trường và nghiệp vụ ở backend. Không coi JSON hợp lệ là nội dung chính xác.

## 5. Quy tắc lưu, điểm và phân quyền

### 5.1. Tạo đề và câu hỏi

- Endpoint lưu chỉ cho ADMIN/TEACHER có đủ quyền thực sự cần dùng: `EXAM_CREATE`, `EXAM_UPDATE`, `QUESTION_CREATE`; kiểm tra ownership và phạm vi course bằng các service/guard hiện có. Kiểm tra ngay trước lúc ghi, kể cả khi lúc gợi ý đã được phép.
- Các endpoint gợi ý và preview mới cũng phải kiểm tra ADMIN/TEACHER và quyền phù hợp ở backend, không dựa vào điều kiện class-level của controller cũ vốn rộng hơn; không cho Student gọi trực tiếp để sử dụng AI.
- Validate `ExamDTO` theo nhóm tạo, dùng lại `ExamConfigValidator`, kiểm tra course/section/lesson và trọng số course. Backend nhận `status` từ form (mặc định `PUBLISHED`) và lưu như form thủ công.
- Validate số lượng 1–30 tổng cộng, giới hạn từng item theo DTO, type được phép theo `ExamTypePolicy`, điểm/trọng số hợp lệ và cấu trúc từng loại câu hỏi bằng validator hiện có. Không tin nội dung AI hoặc frontend.
- `points` của Question là **trọng số tương đối**, không đồng nghĩa trực tiếp điểm trên thang `maxScore`; hệ thống phân bổ điểm theo tỷ lệ. Cho người dùng xem/sửa trọng số và thang điểm rõ ràng trước khi lưu.
- Để hỗ trợ trọng số khác 1 mà không đổi hành vi endpoint cũ, tách/tái sử dụng logic lưu câu hỏi dùng chung và cho **flow mới** truyền điểm đã duyệt sau validation. `commit-to-exam` hiện tại vẫn giữ hành vi cũ, trừ khi có quyết định thay đổi riêng. Kiểm thử cả chấm điểm, bản sao câu hỏi và rubric.
- Luồng Create with AI không sinh câu hỏi và không tạo câu gắn `examId`; câu được chọn từ kho và `resolveQuestions` chép vào đề như form thủ công. Hàm lưu grading config cũ của luồng AI sinh câu không được dùng trong luồng này.
- Thực hiện tạo Exam, tạo/gắn câu hỏi và ghi nhận kết quả idempotency trong cùng transaction; lỗi bất kỳ phải rollback toàn bộ. Không sửa/xóa đề có sẵn để phục hồi.

### 5.2. Chống tạo trùng

- Frontend tạo một key cho một lần xác nhận, giữ nguyên key và payload khi thử lại do mất kết nối; chỉ tạo key mới khi người dùng thực hiện yêu cầu mới. Không tự động retry với payload đã thay đổi.
- Khảo sát tái sử dụng [IdempotencyStore](../../backend/src/main/java/com/example/starter_project_2025/system/project/IdempotencyStore.java) và bảng `idempotency_records` hiện có: phạm vi actor + operation + key, hash payload, unique constraint và hoàn tất cùng transaction lưu Exam. Không giả định cơ chế project dùng được nguyên vẹn nếu chưa kiểm tra dependency, migration và concurrency.
- Cùng key/cùng payload sau thành công phải trả cùng kết quả; cùng key/khác payload trả conflict; request đang chạy phải có thông báo xử lý rõ ràng. Thiết kế khóa/lease phải ngăn hai transaction cùng tạo đề kể cả khi lease hết hạn. Chỉ lưu metadata cần thiết như hash và `examId`, không lưu transcript/audio hay toàn bộ câu hỏi trong bản ghi idempotency.
- Cơ chế hiện có lưu kết quả hoàn tất trong 24 giờ; sau thời gian đó không hứa chống trùng vô hạn. UI phải báo trạng thái không chắc chắn và cho người dùng kiểm tra danh sách đề trước khi tạo lại.

## 6. Audio, AI và bảo mật

- Chỉ dùng microphone trong secure context (HTTPS hoặc localhost), xử lý quyền bị từ chối, không có thiết bị, lỗi thiết bị và hủy thao tác. Dừng media tracks khi kết thúc/đóng modal.
- Kiểm tra `MediaRecorder.isTypeSupported`, MIME và dữ liệu thực tế; không giả định `.wav` luôn là đầu ra của MediaRecorder. Đề xuất giới hạn khởi đầu **60 giây / 5 MB**, cần xác nhận bằng thử nghiệm và cấu hình triển khai; kiểm tra đồng thời giới hạn multipart của ứng dụng và giới hạn provider.
- Ưu tiên gửi audio inline cho yêu cầu nhỏ, không thêm lưu trữ file phía server. Không log audio, transcript, prompt, key hoặc câu hỏi; chỉ log trạng thái, thời gian, mã lỗi/correlation ID không nhạy cảm. Nếu phải dùng lưu trữ tạm hoặc Files API, cần chính sách lưu giữ/xóa riêng trước khi triển khai.
- Dùng timeout theo cấu hình, không hứa 1–2 giây hay 10–30 giây. Giới hạn số request và kích thước hợp lý; kiểm tra quota, chi phí, ngôn ngữ và sự tương thích model với audio/structured output bằng thử nghiệm. Không để nội dung transcript thao túng quyền hoặc workflow.
- Nguồn tham khảo: [Gemini audio](https://ai.google.dev/gemini-api/docs/audio), [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output), [quyền micro và secure context](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

## 7. Phạm vi thay đổi dự kiến

| Khu vực | Thay đổi dự kiến |
|---|---|
| Backend AI | DTO/validation và service mới cho gợi ý text/audio; mở rộng controller theo route ở mục 4; tái sử dụng cấu hình/client Gemini khi phù hợp. |
| Backend lưu đề | Service điều phối giao dịch mới, tái sử dụng Exam/Question service, quyền và validation. Tách logic lưu câu hỏi cần thiết để hỗ trợ `points` cho flow mới, không thay đổi contract cũ. |
| Idempotency / database | Ưu tiên dùng cơ chế `idempotency_records` hiện có sau khi xác minh; không cần bảng audio/transcript. Nếu môi trường chưa có schema tương ứng hoặc cơ chế cũ không phù hợp, dừng để thống nhất migration bổ sung trước khi áp dụng. |
| Frontend | Tích hợp vào form tạo Exam; bổ sung điều khiển ghi âm, transcript, nhãn gợi ý và trạng thái lỗi. Tái sử dụng/tách preview AI hiện có; thêm API client và type phù hợp. |
| Kiểm thử | Bổ sung test backend/frontend có trọng tâm theo mục 8; không gọi Gemini thật trong test tự động và không dùng database thật. |

## 8. Kiểm thử và tiêu chí nghiệm thu

1. **Phân tích:** text/audio hợp lệ; tiếng Việt lẫn thuật ngữ kỹ thuật; thông tin thiếu/mơ hồ; transcript sửa rồi phân tích lại; JSON sai, enum sai, key thiếu, timeout/quota, nội dung rỗng, file quá giới hạn và MIME không hỗ trợ. Mock provider; không khẳng định chất lượng nhận diện thực tế từ mock.
2. **Quyền:** ADMIN/TEACHER đủ quyền; thiếu từng quyền; Student bị từ chối; Teacher không được liên kết course ngoài phạm vi; course thay đổi quyền giữa lúc gợi ý và lưu.
3. **Nghiệp vụ:** 1 và 30 câu hợp lệ, vượt giới hạn bị từ chối; 0 câu được phép khi lưu (ở mọi trạng thái); loại câu không hợp `examType`; option/rubric/code sai; giá trị mặc định được đánh dấu; điểm/trọng số khác 1 sau lưu và tính điểm đúng.
4. **Tính toàn vẹn:** lỗi lưu câu bất kỳ rollback cả đề; request đồng thời/cùng key, timeout sau commit và retry, key trùng với payload khác, hết hạn lease và khôi phục sau restart không tạo bản sao ngoài ý muốn trong thời hạn bảo đảm.
5. **Frontend:** trạng thái chờ/lỗi, quyền micro, thiết bị không hỗ trợ, fallback, sửa transcript, preview/sửa/chọn câu, hủy, responsive và dark mode. Giữ nguyên tạo đề thủ công và AI Generator cũ.
6. **Xác minh tích hợp:** build backend/frontend, test liên quan và thử API/UI trên môi trường demo cô lập; chỉ thực hiện thử Gemini/audio thật khi cấu hình, quyền sử dụng dịch vụ và dữ liệu thử an toàn đã được xác nhận.

Kiểm tra nền trước khi triển khai: lần kiểm tra gần nhất, Maven test bị chặn bởi lỗi biên dịch test Exam có sẵn và frontend build bị chặn bởi lỗi TypeScript ở `ExamQuestionsPanel.tsx`. Cần chạy lại và phân biệt lỗi nền với lỗi mới; không tự sửa phần ngoài phạm vi.

## 9. Các quyết định cần thống nhất trước khi code

- Xác nhận MVP bao gồm **audio Gemini + nhập text**, hay làm text trước để giảm rủi ro tích hợp.
- Xác nhận cho phép cấu hình trọng số câu hỏi khác 1 ở flow mới; nếu chưa thống nhất thì chỉ hiển thị/ghi 1 và nói rõ giới hạn, không giả vờ lưu điểm khác.
- Xác nhận giới hạn audio, chính sách gửi/lưu giữ dữ liệu và sử dụng Gemini; kiểm tra tài khoản/model/quota thực tế.
- Xác nhận cách tái sử dụng idempotency hiện có và chính sách khi key hết hạn; thay đổi schema chỉ thực hiện sau khi kiểm tra môi trường và được đồng ý.
