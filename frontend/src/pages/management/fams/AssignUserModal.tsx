import React, { useEffect, useState } from 'react';
import { Form, Modal, Select, message } from 'antd';
import { userApi } from '@/api/features/rbac/user.api';
import type { UserDTO } from '@/types';

interface AssignUserModalProps {
    open: boolean;
    department: any | null;
    onCancel: () => void;
    onSuccess?: () => void;
}

export const AssignUserModal: React.FC<AssignUserModalProps> = ({ open, department, onCancel, onSuccess }) => {
    const [form] = Form.useForm();
    const [users, setUsers] = useState<UserDTO[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!open) return;
        setLoading(true);
        userApi.getAll()
            .then(setUsers)
            .catch((error: any) => {
                message.error(error?.response?.data?.message || 'Không thể tải danh sách người dùng.');
                setUsers([]);
            })
            .finally(() => setLoading(false));
    }, [open]);

    useEffect(() => {
        if (open && department) {
            form.setFieldsValue({
                userIds: users.filter((user) => user.departmentIds?.some((id) => Number(id) === Number(department.id)))
                    .map((user) => Number(user.id)),
            });
        }
    }, [open, department, users, form]);

    const handleSubmit = async (values: { userIds?: number[] }) => {
        if (!department) return;
        try {
            const selectedIds = new Set((values.userIds ?? []).map(Number));
            const changedUsers = users.filter((user) => {
                const hasDepartment = user.departmentIds?.some((id) => Number(id) === Number(department.id)) ?? false;
                return hasDepartment !== selectedIds.has(Number(user.id));
            });
            await Promise.all(changedUsers.map((user) => {
                const departmentIds = new Set((user.departmentIds ?? []).map(Number));
                if (selectedIds.has(Number(user.id))) {
                    departmentIds.add(Number(department.id));
                } else {
                    departmentIds.delete(Number(department.id));
                }
                return userApi.update(String(user.id), {
                    ...user,
                    departmentIds: Array.from(departmentIds),
                });
            }));
            message.success(`Đã cập nhật ${selectedIds.size} thành viên cho phòng ban.`);
            onSuccess?.();
            onCancel();
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể gửi yêu cầu cập nhật thành viên.');
        }
    };

    return (
        <Modal
            title={`Quản lý thành viên - ${department?.name ?? ''}`}
            open={open}
            onCancel={onCancel}
            onOk={() => form.submit()}
            okText="Lưu thay đổi"
            cancelText="Hủy"
        >
            <Form form={form} layout="vertical" preserve={false} onFinish={handleSubmit}>
                <Form.Item name="userIds" label="Thành viên phòng ban">
                    <Select
                        mode="multiple"
                        showSearch
                        optionFilterProp="label"
                        placeholder="Tìm kiếm và chọn người dùng"
                        loading={loading}
                        options={users.map((user) => ({
                            value: Number(user.id),
                            label: `${[user.firstName, user.lastName].filter(Boolean).join(' ') || user.username} (${user.email})`,
                        }))}
                    />
                </Form.Item>
            </Form>
        </Modal>
    );
};
