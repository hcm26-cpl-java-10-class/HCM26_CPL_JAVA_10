import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";
import { useCallback, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import {
  MockInterviewLanguageContext,
  useMockInterviewLanguage,
  type MockInterviewLanguage,
} from "./mock-interview-language-context";

const vietnameseCopy: Record<string, string> = {
  "Career readiness": "Sẵn sàng cho sự nghiệp",
  "Mock Interviews": "Phỏng vấn mô phỏng",
  "Recorded interviews": "Phỏng vấn đã ghi hình",
  "Recorded invitations": "Lời mời phỏng vấn đã ghi hình",
  "Recorded interview invitations": "Lời mời phỏng vấn đã ghi hình",
  "Video interviews sent to students": "Các buổi phỏng vấn video đã gửi cho học viên",
  "Awaiting response": "Đang chờ phản hồi",
  "Invitations not yet submitted": "Lời mời chưa được nộp câu trả lời",
  "Video answers ready to review": "Câu trả lời video sẵn sàng để đánh giá",
  "Feedback published": "Đã công bố phản hồi",
  "Scorecards shared with students": "Phiếu đánh giá đã chia sẻ với học viên",
  "Video-based interviews appear here. Open an invitation to track responses and review submitted answers.":
    "Các buổi phỏng vấn bằng video sẽ hiển thị tại đây. Mở lời mời để theo dõi phản hồi và xem câu trả lời đã nộp.",
  "Manage invitations": "Quản lý lời mời",
  invitation: "lời mời",
  invitations: "lời mời",
  "Loading recorded invitations…": "Đang tải lời mời phỏng vấn đã ghi hình…",
  "Recorded invitations could not be loaded. Please try again.":
    "Không thể tải lời mời phỏng vấn đã ghi hình. Vui lòng thử lại.",
  "No recorded invitations yet": "Chưa có lời mời phỏng vấn đã ghi hình",
  "Create an invitation to choose questions, select students, and collect video answers.":
    "Tạo lời mời để chọn câu hỏi, chọn học viên và nhận câu trả lời video.",
  Reviewer: "Người đánh giá",
  "Not assigned": "Chưa phân công",
  "Invitation sent": "Đã gửi lời mời",
  "Response due": "Hạn trả lời",
  "Not submitted": "Chưa nộp câu trả lời",
  "Create recorded invitation": "Tạo lời mời phỏng vấn ghi hình",
  "Waiting for student": "Đang chờ học viên",
  "Ready to publish": "Sẵn sàng công bố",
  "Needs review": "Cần đánh giá",
  "Showing the 5 most recent invitations out of {count}.": "Đang hiển thị 5 lời mời gần đây nhất trong tổng số {count}.",
  "Legacy scheduled sessions": "Buổi phỏng vấn lên lịch theo quy trình cũ",
  "Your legacy scheduled interviews": "Các buổi phỏng vấn lên lịch cũ của bạn",
  "Legacy scheduled interviews · read only": "Buổi phỏng vấn lên lịch cũ · chỉ đọc",
  "No legacy scheduled interviews": "Chưa có buổi phỏng vấn lên lịch cũ",
  "Older scheduled interviews will appear here for reference.":
    "Các buổi phỏng vấn lên lịch cũ sẽ hiển thị tại đây để tham khảo.",
  "This read-only legacy schedule is separate from the recorded invitations shown above.":
    "Lịch cũ chỉ đọc này tách biệt với các lời mời ghi hình ở phía trên.",
  "Existing scheduled sessions are preserved for reference. Create new work through recorded interview invitations.":
    "Các buổi đã lên lịch cũ được giữ lại để tham khảo. Hãy tạo buổi mới bằng lời mời phỏng vấn ghi hình.",
  "These older scheduled interviews are kept for reference. New invitations use recorded video answers.":
    "Các buổi phỏng vấn lên lịch cũ được giữ để tham khảo. Lời mời mới sử dụng câu trả lời video.",
  "Older scheduled interviews are listed here for reference.":
    "Các buổi phỏng vấn lên lịch cũ được liệt kê tại đây để tham khảo.",
  "Could not save interview format": "Không thể lưu bộ phỏng vấn",
  "Could not save interview schedule": "Không thể lưu lịch phỏng vấn",
  "Could not archive interview type": "Không thể lưu trữ bộ phỏng vấn",
  INVITED: "Đã gửi lời mời",
  RECORDING: "Đang ghi hình",
  SUBMITTED: "Đã nộp câu trả lời",
  EXPIRED: "Đã hết hạn",
  NOT_REQUESTED: "Chưa yêu cầu AI",
  NOT_CONSENTED: "Không đồng ý xử lý AI",
  QUEUED: "Đang chờ xử lý AI",
  PROCESSING: "Đang xử lý AI",
  RETRY_WAIT: "Đang chờ thử lại AI",
  FAILED: "Phân tích AI thất bại",
  "Give learners a structured place to practise, receive actionable feedback, and build confidence for real interviews.":
    "Cung cấp môi trường luyện tập có cấu trúc, phản hồi thiết thực và giúp học viên tự tin hơn trước các buổi phỏng vấn thực tế.",
  "Find a practice time": "Tìm lịch luyện tập",
  "Availability & requests": "Lịch trống và yêu cầu",
  "Manage formats": "Quản lý bộ phỏng vấn",
  "Schedule interview": "Lên lịch phỏng vấn",
  "My sessions": "Buổi phỏng vấn của tôi",
  "Practice interviews assigned to you": "Các buổi luyện tập được phân công cho bạn",
  Scheduled: "Đã lên lịch",
  "Upcoming practice sessions": "Các buổi luyện tập sắp tới",
  "Feedback ready": "Đã có phản hồi",
  "Published scorecards to review": "Phiếu đánh giá đã công bố cần xem",
  "Total sessions": "Tổng số buổi",
  "Within your tenant": "Trong phạm vi đơn vị của bạn",
  Completed: "Đã hoàn thành",
  "Ready for review": "Sẵn sàng để đánh giá",
  "Interview formats": "Bộ phỏng vấn",
  "Reusable question sets": "Bộ câu hỏi có thể tái sử dụng",
  "Reusable structures keep every practice session consistent.":
    "Cấu trúc có thể tái sử dụng giúp các buổi luyện tập nhất quán.",
  "Save interview type changes?": "Lưu thay đổi bộ phỏng vấn?",
  'Update "{name}" with the changes entered? This may affect future sessions using this format.':
    'Cập nhật "{name}" theo nội dung đã nhập? Thay đổi này có thể ảnh hưởng đến các buổi phỏng vấn sau sử dụng bộ này.',
  "Save changes": "Lưu thay đổi",
  "Save schedule changes?": "Lưu thay đổi lịch?",
  "Update the scheduled interview with {studentName}? Both participants may receive an updated notification.":
    "Cập nhật lịch phỏng vấn với {studentName}? Cả hai người tham gia có thể nhận được thông báo cập nhật.",
  "Save schedule": "Lưu lịch",
  "Archive interview type?": "Lưu trữ bộ phỏng vấn?",
  'Archive "{name}"? It will no longer be available for new sessions; existing interview records will be preserved.':
    'Lưu trữ "{name}"? Bộ này sẽ không dùng được cho buổi mới; các bản ghi hiện có vẫn được giữ nguyên.',
  "Archive type": "Lưu trữ bộ",
  "Cancel interview?": "Hủy buổi phỏng vấn?",
  "Cancel the scheduled interview with {studentName}? This cannot be undone, and the participants will be notified.":
    "Hủy buổi phỏng vấn đã lên lịch với {studentName}? Thao tác này không thể hoàn tác và những người tham gia sẽ được thông báo.",
  "Cancel interview": "Hủy buổi phỏng vấn",
  "Interview schedule saved. Participants will receive an in-app notification.":
    "Đã lưu lịch phỏng vấn. Những người tham gia sẽ nhận thông báo trong ứng dụng.",
  "Interview type saved.": "Đã lưu bộ phỏng vấn.",
  "Interview type archived.": "Đã lưu trữ bộ phỏng vấn.",
  "Interview cancelled.": "Đã hủy buổi phỏng vấn.",
  "Interview overview": "Tổng quan phỏng vấn",
  "Interview workspace": "Khu vực phỏng vấn",
  "My interviews": "Phỏng vấn của tôi",
  Sessions: "Các buổi phỏng vấn",
  "Formats & scorecards": "Bộ phỏng vấn và phiếu đánh giá",
  Schedule: "Lên lịch",
  "Book a time": "Đặt lịch",
  "Your interview schedule": "Lịch phỏng vấn của bạn",
  "Session queue": "Danh sách buổi phỏng vấn",
  "Keep track of upcoming practice and published feedback.":
    "Theo dõi các buổi luyện tập sắp tới và phản hồi đã công bố.",
  "Review scheduled sessions and follow up on scorecards.":
    "Xem lại các buổi đã lên lịch và tiếp tục xử lý phiếu đánh giá.",
  session: "buổi",
  sessions: "buổi",
  "Loading interview sessions…": "Đang tải các buổi phỏng vấn…",
  "Interview sessions could not be loaded: {error}": "Không thể tải các buổi phỏng vấn: {error}",
  Retry: "Thử lại",
  "No interviews yet": "Chưa có buổi phỏng vấn",
  "Scheduled interviews will appear here.": "Các buổi phỏng vấn đã lên lịch sẽ hiển thị tại đây.",
  "Create an interview type and schedule the first session.":
    "Tạo bộ phỏng vấn và lên lịch cho buổi đầu tiên.",
  "Find an available time": "Tìm khung giờ còn trống",
  "Schedule an interview": "Lên lịch phỏng vấn",
  "Reschedule interview": "Đổi lịch phỏng vấn",
  "Create an interview format": "Tạo bộ phỏng vấn",
  Interview: "Buổi phỏng vấn",
  Interviewer: "Người phỏng vấn",
  "Date & time": "Ngày và giờ",
  Status: "Trạng thái",
  Feedback: "Phản hồi",
  Student: "Học viên",
  Actions: "Thao tác",
  "View feedback": "Xem phản hồi",
  "View details": "Xem chi tiết",
  Scorecard: "Phiếu đánh giá",
  Details: "Chi tiết",
  Reschedule: "Đổi lịch",
  Cancel: "Hủy",
  "Loading interview types…": "Đang tải các bộ phỏng vấn…",
  "No interview types configured yet. Create a format to start scheduling sessions.":
    "Chưa có bộ phỏng vấn nào. Hãy tạo một bộ để bắt đầu lên lịch.",
  Active: "Đang hoạt động",
  competencies: "năng lực",
  questions: "câu hỏi",
  Edit: "Chỉnh sửa",
  Archive: "Lưu trữ",
  "Edit interview type": "Chỉnh sửa bộ phỏng vấn",
  "Create interview type": "Tạo bộ phỏng vấn",
  "Define the competencies and questions used in each scorecard.":
    "Xác định các năng lực và câu hỏi dùng trong từng phiếu đánh giá.",
  Name: "Tên",
  Description: "Mô tả",
  "Duration in minutes": "Thời lượng (phút)",
  Competencies: "Năng lực",
  "One per line: name | weight | max score | description":
    "Mỗi dòng một năng lực: tên | trọng số | điểm tối đa | mô tả",
  "Maximum {count} competencies. Name: 120 characters; description: 500 characters.":
    "Tối đa {count} năng lực. Tên: 120 ký tự; mô tả: 500 ký tự.",
  "Question set": "Bộ câu hỏi",
  "One question per line; optionally append | competency name":
    "Mỗi dòng một câu hỏi; có thể thêm | tên năng lực ở cuối",
  "Maximum {count} questions. Each question: up to 2,000 characters; competency name: 120.":
    "Tối đa {count} câu hỏi. Mỗi câu tối đa 2.000 ký tự; tên năng lực tối đa 120 ký tự.",
  "Saving…": "Đang lưu…",
  "Create type": "Tạo bộ",
  "Discard changes": "Bỏ thay đổi",
  "Choose participants and a time. Both participants receive an in-app notification.":
    "Chọn người tham gia và thời gian. Cả hai người tham gia sẽ nhận thông báo trong ứng dụng.",
  "Interview type": "Loại phỏng vấn",
  "Interview format": "Bộ phỏng vấn",
  "Select a format": "Chọn bộ phỏng vấn",
  "Date and start time": "Ngày và giờ bắt đầu",
  "Select a type": "Chọn loại phỏng vấn",
  "Select a student": "Chọn học viên",
  "Select an interviewer": "Chọn người phỏng vấn",
  "Local date and time": "Ngày và giờ theo múi giờ địa phương",
  "IANA time zone": "Múi giờ IANA",
  "External meeting URL (optional)": "Đường dẫn phòng họp bên ngoài (không bắt buộc)",
  "Scheduling options could not be loaded: {error}":
    "Không thể tải các tùy chọn lên lịch: {error}",
  "Confirm schedule": "Xác nhận lịch",
  "Reminders are queued for the 24-hour window before the session.":
    "Lời nhắc được đưa vào hàng đợi cho khoảng thời gian 24 giờ trước buổi phỏng vấn.",
  "This action is not available for your role.": "Vai trò của bạn không được phép thực hiện thao tác này.",
  SCHEDULED: "Đã lên lịch",
  COMPLETED: "Đã hoàn thành",
  CANCELLED: "Đã hủy",
  NO_SHOW: "Không tham dự",
  OPEN: "Còn trống",
  REQUESTED: "Đang có yêu cầu",
  BOOKED: "Đã đặt",
  PENDING: "Đang chờ",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
  WITHDRAWN: "Đã rút",
  "Go back": "Quay lại",
  Confirm: "Xác nhận",
  "Enter an interview type name and a whole-number duration.":
    "Nhập tên bộ phỏng vấn và thời lượng là số nguyên.",
  "Interview type name is limited to 120 characters and description to 1,000.":
    "Tên bộ phỏng vấn tối đa 120 ký tự, mô tả tối đa 1.000 ký tự.",
  "Duration must be between 15 and 480 minutes.": "Thời lượng phải từ 15 đến 480 phút.",
  "Add no more than {count} competencies.": "Chỉ được thêm tối đa {count} năng lực.",
  "Competency names are limited to 120 characters and descriptions to 500.":
    "Tên năng lực tối đa 120 ký tự và mô tả tối đa 500 ký tự.",
  "Add at least one valid competency using: name | weight | max score | description.":
    "Thêm ít nhất một năng lực hợp lệ theo định dạng: tên | trọng số | điểm tối đa | mô tả.",
  "Add at least one interview question.": "Thêm ít nhất một câu hỏi phỏng vấn.",
  "Add no more than {count} questions.": "Chỉ được thêm tối đa {count} câu hỏi.",
  "Question text is limited to 2,000 characters and competency names to 120.":
    "Nội dung câu hỏi tối đa 2.000 ký tự và tên năng lực tối đa 120 ký tự.",
  "Complete the interview type, student, interviewer, date, and time zone.":
    "Điền loại phỏng vấn, học viên, người phỏng vấn, ngày và múi giờ.",
  "Time zone is limited to 64 characters and meeting URL to 1,000.":
    "Múi giờ tối đa 64 ký tự và đường dẫn phòng họp tối đa 1.000 ký tự.",
  "Interview scorecard": "Phiếu đánh giá phỏng vấn",
  Close: "Đóng",
  "Loading scorecard…": "Đang tải phiếu đánh giá…",
  "Scorecard could not be loaded: {error}": "Không thể tải phiếu đánh giá: {error}",
  Weight: "Trọng số",
  Max: "Tối đa",
  Score: "Điểm",
  "Published criterion feedback": "Nhận xét tiêu chí được công bố",
  "Private interviewer notes": "Ghi chú riêng của người phỏng vấn",
  "Never included in student feedback.": "Không bao giờ hiển thị trong phản hồi dành cho học viên.",
  "Overall feedback": "Nhận xét tổng thể",
  Recommendation: "Đề xuất",
  "Recommendation for the candidate": "Đề xuất dành cho ứng viên",
  "Save draft": "Lưu bản nháp",
  "Submit and lock scorecard?": "Nộp và khóa phiếu đánh giá?",
  "After submission, this scorecard cannot be edited. Make sure all scores and feedback are correct.":
    "Sau khi nộp, phiếu đánh giá không thể chỉnh sửa. Hãy kiểm tra điểm số và phản hồi trước khi tiếp tục.",
  "Submit scorecard": "Nộp phiếu đánh giá",
  "Submitting…": "Đang nộp…",
  "Publish feedback to student?": "Công bố phản hồi cho học viên?",
  "The student will be able to see the overall and criterion feedback. Private interviewer notes will remain hidden.":
    "Học viên sẽ xem được nhận xét tổng thể và theo tiêu chí. Ghi chú riêng của người phỏng vấn vẫn được ẩn.",
  "Publish feedback": "Công bố phản hồi",
  "Publishing…": "Đang công bố…",
  Published: "Đã công bố",
  "Scorecard locked after submission.": "Phiếu đánh giá đã khóa sau khi nộp.",
  "Scorecard saved.": "Đã lưu phiếu đánh giá.",
  "Feedback published to the student.": "Đã công bố phản hồi cho học viên.",
  characters: "ký tự",
  "Interview reminders": "Nhắc lịch phỏng vấn",
  "Choose when you receive an in-app reminder for upcoming sessions.":
    "Chọn thời điểm nhận lời nhắc trong ứng dụng cho các buổi sắp tới.",
  "Loading preference…": "Đang tải tùy chọn…",
  "Remind me": "Nhắc tôi",
  "48 hours before": "Trước 48 giờ",
  "24 hours before": "Trước 24 giờ",
  "1 hour before": "Trước 1 giờ",
  "No reminder": "Không nhắc",
  "Reminder preference updated.": "Đã cập nhật tùy chọn nhắc lịch.",
  "Practice progress": "Tiến độ luyện tập",
  "Based only on feedback your interviewer has published.":
    "Chỉ dựa trên phản hồi đã được người phỏng vấn công bố.",
  review: "lần đánh giá",
  reviews: "lần đánh giá",
  "Your progress will appear here": "Tiến độ của bạn sẽ hiển thị tại đây",
  "Complete a practice interview and wait for your interviewer to publish the scorecard. No sample scores are shown.":
    "Hoàn thành một buổi phỏng vấn luyện tập và chờ người phỏng vấn công bố phiếu đánh giá. Không hiển thị điểm mẫu.",
  "Score trend": "Xu hướng điểm số",
  "Weighted score trend": "Xu hướng điểm có trọng số",
  "Publish another scorecard to compare your progress over time.":
    "Hãy công bố thêm phiếu đánh giá để so sánh tiến độ theo thời gian.",
  "Competency performance": "Kết quả theo năng lực",
  "Competency snapshot": "Tổng quan năng lực",
  "No published competency scores yet.": "Chưa có điểm năng lực nào được công bố.",
  "Weighted score": "Điểm có trọng số",
  "Average score": "Điểm trung bình",
  "Publish interviewer availability": "Công bố khung giờ phỏng vấn",
  "Students can request a published slot. It becomes a scheduled interview only after approval.":
    "Học viên có thể yêu cầu khung giờ đã công bố. Buổi phỏng vấn chỉ được lên lịch sau khi yêu cầu được duyệt.",
  "Choose an interview format, date and time, and time zone.":
    "Chọn bộ phỏng vấn, ngày giờ và múi giờ.",
  "Choose the interviewer who is offering this time.":
    "Chọn người phỏng vấn cung cấp khung giờ này.",
  "Meeting room URL": "Đường dẫn phòng họp",
  optional: "không bắt buộc",
  "Publish time": "Công bố khung giờ",
  "Availability published for student booking.": "Đã công bố khung giờ để học viên đặt lịch.",
  "Available practice times": "Khung giờ luyện tập còn trống",
  "Choose a time that works for you. Your interviewer will approve or decline the request.":
    "Chọn thời gian phù hợp. Người phỏng vấn sẽ duyệt hoặc từ chối yêu cầu.",
  "Loading available times…": "Đang tải khung giờ còn trống…",
  "Available times could not be loaded: {error}": "Không thể tải khung giờ: {error}",
  "No open times right now": "Hiện không có khung giờ trống",
  "Check back later. New times appear as interviewers publish availability.":
    "Vui lòng quay lại sau. Khung giờ mới sẽ xuất hiện khi người phỏng vấn công bố lịch trống.",
  Open: "Còn trống",
  minutes: "phút",
  "with {name}": "với {name}",
  "Request this interview time?": "Gửi yêu cầu cho khung giờ này?",
  "{type} with {interviewer} at {time}. The slot is reserved while the interviewer reviews your request.":
    "{type} với {interviewer} lúc {time}. Khung giờ sẽ được giữ trong khi người phỏng vấn xem xét yêu cầu.",
  "Send request": "Gửi yêu cầu",
  "Request time": "Yêu cầu khung giờ",
  "Request sent. The interviewer must approve it before the session is scheduled.":
    "Đã gửi yêu cầu. Người phỏng vấn cần duyệt trước khi buổi phỏng vấn được lên lịch.",
  "Booking request withdrawn.": "Đã rút yêu cầu đặt lịch.",
  "Availability slot removed.": "Đã gỡ khung giờ trống.",
  "Booking approved and interview scheduled.": "Đã duyệt yêu cầu và lên lịch phỏng vấn.",
  "Request declined. The time is available again.": "Đã từ chối yêu cầu. Khung giờ hiện đã trống trở lại.",
  "My booking requests": "Yêu cầu đặt lịch của tôi",
  "Booking requests": "Yêu cầu đặt lịch",
  pending: "đang chờ",
  "A request is not a confirmed interview until your interviewer approves it.":
    "Yêu cầu chỉ trở thành buổi phỏng vấn đã xác nhận sau khi người phỏng vấn duyệt.",
  "Review requests for slots assigned to you. Approval creates the interview and scorecard.":
    "Xem các yêu cầu cho khung giờ được phân công. Khi duyệt, hệ thống sẽ tạo buổi phỏng vấn và phiếu đánh giá.",
  "Loading booking requests…": "Đang tải yêu cầu đặt lịch…",
  "Booking requests could not be loaded: {error}": "Không thể tải yêu cầu đặt lịch: {error}",
  "You have not requested an interview time yet.":
    "Bạn chưa yêu cầu khung giờ phỏng vấn nào.",
  "No learners have requested your availability.":
    "Chưa có học viên nào yêu cầu khung giờ bạn công bố.",
  "Withdraw booking request?": "Rút yêu cầu đặt lịch?",
  "The time will be released for other learners to request.":
    "Khung giờ sẽ được mở lại để học viên khác yêu cầu.",
  "Withdraw request": "Rút yêu cầu",
  "Approve and schedule this interview?": "Duyệt và lên lịch buổi phỏng vấn này?",
  "This creates a confirmed {type} session with {student} at {time}.":
    "Thao tác này tạo buổi phỏng vấn {type} đã xác nhận với {student} lúc {time}.",
  "Approve request": "Duyệt yêu cầu",
  "Decline this booking request?": "Từ chối yêu cầu đặt lịch này?",
  "The learner will be notified and the time will become available again.":
    "Học viên sẽ nhận được thông báo và khung giờ sẽ trống trở lại.",
  "Decline request": "Từ chối yêu cầu",
  "Published availability": "Khung giờ đã công bố",
  "Open times are bookable; requested times are held until you decide.":
    "Khung giờ trống có thể được đặt; khung giờ đã có yêu cầu sẽ được giữ đến khi bạn quyết định.",
  "Loading availability…": "Đang tải khung giờ…",
  "Availability could not be loaded: {error}": "Không thể tải khung giờ: {error}",
  "No availability has been published.": "Chưa có khung giờ nào được công bố.",
  "Remove this available time?": "Gỡ khung giờ này?",
  "Students will no longer be able to request this slot.":
    "Học viên sẽ không thể yêu cầu khung giờ này nữa.",
  "Remove time": "Gỡ khung giờ",
  Remove: "Gỡ",
  "Interviewer: {name}": "Người phỏng vấn: {name}",
  "Learner: {name}": "Học viên: {name}",
  Withdraw: "Rút yêu cầu",
  Decline: "Từ chối",
  "Approve & schedule": "Duyệt và lên lịch",
  "Practice action plan": "Kế hoạch luyện tập",
  "Turn your published feedback into focused next steps.":
    "Biến phản hồi đã công bố thành các bước luyện tập cụ thể.",
  "Add concrete follow-up actions after publishing the scorecard.":
    "Thêm các việc cần làm cụ thể sau khi công bố phiếu đánh giá.",
  "Loading practice actions…": "Đang tải các việc luyện tập…",
  "Practice actions could not be loaded: {error}":
    "Không thể tải các việc luyện tập: {error}",
  "Your interviewer has not added any follow-up actions yet.":
    "Người phỏng vấn chưa thêm việc cần làm nào.",
  "No practice actions have been added to this session.":
    "Chưa có việc luyện tập nào được thêm cho buổi này.",
  "Mark {title} incomplete": "Đánh dấu {title} chưa hoàn thành",
  "Mark {title} complete": "Đánh dấu {title} hoàn thành",
  "Due {date}": "Hạn {date}",
  "Next practice action": "Việc luyện tập tiếp theo",
  "e.g. Practise explaining database indexing trade-offs":
    "Ví dụ: Luyện giải thích các lựa chọn đánh đổi khi lập chỉ mục cơ sở dữ liệu",
  Guidance: "Hướng dẫn",
  "Describe an achievable next step.": "Mô tả một bước tiếp theo khả thi.",
  "Target date": "Ngày mục tiêu",
  "Practice action added.": "Đã thêm việc luyện tập.",
  "Enter an action title.": "Nhập tiêu đề việc cần làm.",
  "Action titles are limited to 120 characters and details to 1,000.":
    "Tiêu đề việc cần làm tối đa 120 ký tự và nội dung chi tiết tối đa 1.000 ký tự.",
  "Adding…": "Đang thêm…",
  "Add action": "Thêm việc",
  "Switch language to Vietnamese": "Đổi ngôn ngữ sang tiếng Việt",
  "Switch language to English": "Đổi ngôn ngữ sang tiếng Anh",
  "Search by name or email…": "Tìm theo tên hoặc email…",
  "No matching people found.": "Không tìm thấy người phù hợp.",
  "Searching people…": "Đang tìm người dùng…",
};

export function MockInterviewLanguageProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const language: MockInterviewLanguage = searchParams.get("lang") === "vi" ? "vi" : "en";
  const setLanguage = useCallback((nextLanguage: MockInterviewLanguage) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextLanguage === "vi") nextParams.set("lang", "vi");
    else nextParams.delete("lang");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);
  const t = useCallback((english: string, values: Record<string, string | number> = {}) => {
    const translated = language === "vi" ? vietnameseCopy[english] ?? english : english;
    return translated.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
      key in values ? String(values[key]) : placeholder,
    );
  }, [language]);

  return (
    <MockInterviewLanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </MockInterviewLanguageContext.Provider>
  );
}

export function MockInterviewLanguageSwitcher() {
  const { language, setLanguage, t } = useMockInterviewLanguage();
  const nextLanguage = language === "en" ? "vi" : "en";

  return (
    <Button
      type="button"
      variant="outline"
      className="rounded-xl border-slate-600 bg-slate-900/60 text-slate-100 hover:bg-slate-800 hover:text-white"
      aria-label={t(language === "en" ? "Switch language to Vietnamese" : "Switch language to English")}
      aria-pressed={language === "vi"}
      onClick={() => setLanguage(nextLanguage)}
    >
      <Languages className="mr-2 size-4" />
      {nextLanguage === "vi" ? "Tiếng Việt" : "English"}
    </Button>
  );
}
