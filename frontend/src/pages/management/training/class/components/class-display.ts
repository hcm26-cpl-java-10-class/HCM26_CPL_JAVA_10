export const readinessLabels = {
    READY: "Sẵn sàng",
    NOT_READY: "Chưa sẵn sàng",
    UNKNOWN: "Chưa xác minh",
    BLOCKED: "Không thể kiểm tra",
};

export const approvalStatusLabels = {
    REQUESTED: "Chờ phê duyệt",
    APPROVED: "Đã phê duyệt",
    REJECTED: "Đã từ chối",
};

export function classProgramLabel(id?: number | null) {
    return id == null ? "—" : `Chương trình #${id}`;
}

const trainingLabels: Record<string, string> = {
    fresher: "Nhân sự mới", intern: "Thực tập sinh", campus: "Sinh viên",
    online: "Trực tuyến", offline: "Trực tiếp", hybrid: "Kết hợp trực tuyến và trực tiếp",
    blended: "Kết hợp nhiều phương thức", class: "Lớp học",
};

export function trainingValue(value: string | undefined) {
    return value ? trainingLabels[value.trim().toLowerCase()] ?? value : undefined;
}

const statusLabels: Record<string, string> = {
    "In progress": "Đang đào tạo",
    "Training completed": "Đã hoàn thành",
    Planning: "Đang lập kế hoạch",
    Assigned: "Đã phân công",
    "Pending close": "Chờ đóng lớp",
    Closed: "Đã đóng",
    Cancelled: "Đã hủy",
    Unknown: "Chưa xác định",
};

export function classStatusLabel(label: string) {
    return statusLabels[label] ?? label;
}

const enrollmentLabels: Record<string, string> = {
    Active: "Đang học", Inactive: "Tạm ngừng", Dropped: "Đã thôi học",
};

export function enrollmentLabel(label: string) {
    return enrollmentLabels[label] ?? label;
}
