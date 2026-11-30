import { describeApiError, type ApiErrorKind } from "@/utils/api-error.utils";

const messages: Partial<Record<ApiErrorKind, string>> = {
    network: "Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối rồi thử lại.",
    unauthorized: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
    forbidden: "Bạn không có quyền thực hiện thao tác này.",
    notFound: "Không tìm thấy lớp học hoặc dữ liệu liên quan. Vui lòng tải lại và thử lại.",
    validation: "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra rồi thử lại.",
    conflict: "Dữ liệu bị trùng hoặc đã thay đổi. Vui lòng tải lại rồi thử lại.",
    upstream: "Hệ thống đào tạo chưa phản hồi. Vui lòng thử lại sau.",
    server: "Máy chủ gặp lỗi. Vui lòng thử lại sau.",
};

const knownDetails: Record<string, string> = {
    "Class code already exists": "Mã lớp đã được sử dụng. Vui lòng chọn mã khác.",
    "Invalid class status transition": "Không thể chuyển lớp sang trạng thái đã chọn.",
    "Cannot deactivate a class with trainee enrollments": "Không thể ngừng sử dụng lớp đang có học viên ghi danh.",
    "Cannot deactivate a class that has started": "Không thể ngừng sử dụng lớp đã khai giảng.",
    "Cannot deactivate a class with sessions": "Không thể ngừng sử dụng lớp đang có buổi học.",
    "Cannot replace the linked program while this class has active teaching assignments.": "Lớp còn phân công đang hoạt động nên chưa thể đổi chương trình liên kết.",
    "Chưa bật quy trình phê duyệt khai giảng.": "Chưa bật quy trình phê duyệt khai giảng.",
    "Lớp chưa đáp ứng đầy đủ điều kiện khai giảng.": "Lớp chưa đáp ứng đầy đủ điều kiện khai giảng.",
    "Lớp phải ở trạng thái Đã phân công.": "Lớp phải ở trạng thái Đã phân công.",
    "Yêu cầu đã thay đổi. Vui lòng tải lại trước khi quyết định.": "Yêu cầu đã thay đổi. Vui lòng tải lại trước khi quyết định.",
    "Thông tin lớp đã thay đổi. Vui lòng gửi lại yêu cầu.": "Thông tin lớp đã thay đổi. Vui lòng gửi lại yêu cầu.",
    "Vui lòng chọn lại quản lý lớp có tài khoản đang hoạt động.": "Vui lòng chọn lại quản lý lớp có tài khoản đang hoạt động.",
};

export function classErrorMessage(
    error: unknown,
    fallback = "Không thể xử lý yêu cầu. Vui lòng thử lại.",
    override?: Partial<Record<ApiErrorKind, string>>,
) {
    const { kind, message } = describeApiError(error);
    if (kind === "validation" || kind === "conflict") {
        const detail = knownClassError(message);
        if (detail) return detail;
        if (kind === "conflict" && /^(An overlapping MAIN|Overlapping MAIN assignment)/.test(message)) {
            return "Đã có phân công chính trùng thời gian hoặc trùng giảng viên cho môn học này.";
        }
    }
    return override?.[kind] ?? messages[kind] ?? fallback;
}

function knownClassError(message: string) {
    return Object.hasOwn(knownDetails, message) ? knownDetails[message] : undefined;
}

export function classFieldErrorMessage(message: string) {
    if (message.startsWith("Class code already exists")) return knownDetails["Class code already exists"];
    if (message.startsWith("Class code duplicates import item")) return "Mã lớp trùng với một dòng khác trong tệp.";
    if (message === "End date must be after start date") return "Ngày kết thúc phải sau ngày bắt đầu.";
    if (message === "New classes must start in planning status") return "Lớp mới phải ở trạng thái Đang lập kế hoạch.";
    if (message === "must not be blank" || message === "must not be null") return "Trường bắt buộc.";
    return knownClassError(message) ?? "Giá trị không hợp lệ. Vui lòng đối chiếu với tệp mẫu.";
}
