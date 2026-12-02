import React, { useState, useEffect, useRef } from 'react';
import {
    Table,
    Input,
    Button,
    Tag,
    Space,
    Dropdown,
    Modal,
    Form,
    Select,
    TreeSelect,
    Breadcrumb,
    Card,
    Row,
    Col,
    message,
    Statistic,
    Empty,
    Descriptions,
    Alert,
} from 'antd';
import {
    SearchOutlined,
    PlusOutlined,
    DownloadOutlined,
    UploadOutlined,
    MinusOutlined,
    DownOutlined,
    MoreOutlined,
    EditOutlined,
    DeleteOutlined,
    RightOutlined,
    UserAddOutlined,
    HistoryOutlined,
    HomeOutlined,
    ApartmentOutlined,
    CheckCircleOutlined,
    UserOutlined,
} from '@ant-design/icons';

import { MainLayout } from '@/components/layout/MainLayout';
import { departmentApi } from '@/api/features/rbac/department.api';
import { locationApi, type LocationDTO, type LocationImportPreview } from '@/api/features/rbac/location.api';
import { roleApi } from '@/api/features/rbac/role.api';
import { userApi } from '@/api/features/rbac/user.api';
import { AssignUserModal } from './AssignUserModal';
import type { RoleDTO, UserDTO } from '@/types';
import * as XLSX from 'xlsx';

interface LocationItem {
    id: number | null;
    name: string;
    isRoot?: boolean;
    parentId?: number | null;
    code?: string;
    depth?: number;
}

const ROOT_LOCATION: LocationItem = { id: null, name: 'Việt Nam', isRoot: true };
const ROOT_LOCATION_PARENT = '__ROOT_LOCATION__';
const ROOT_LOCATION_KEY = 'root-location';
const DEPARTMENT_IMPORT_HEADERS = ['Mã phòng ban', 'Tên phòng ban', 'Location Code', 'Phòng ban cha (Mã)', 'Trạng thái'];
const LOCATION_IMPORT_HEADERS = ['Mã địa điểm', 'Tên địa điểm', 'Địa điểm cha (Mã)', 'Trạng thái'];

const LocationDepartmentPage: React.FC = () => {
    const [departments, setDepartments] = useState<any[]>([]);
    const [users, setUsers] = useState<UserDTO[]>([]);
    const [roles, setRoles] = useState<RoleDTO[]>([]);
    const [locations, setLocations] = useState<LocationDTO[]>([]);
    const [loadingLocations, setLoadingLocations] = useState(false);
    const [locationsLoadError, setLocationsLoadError] = useState(false);
    const [loading, setLoading] = useState<boolean>(false);
    const [departmentsLoadError, setDepartmentsLoadError] = useState(false);
    const [searchText, setSearchText] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<string | undefined>();
    const [levelFilter, setLevelFilter] = useState<string | undefined>();
    const [missingAdminOnly, setMissingAdminOnly] = useState(false);
    const [expandedDepartmentKeys, setExpandedDepartmentKeys] = useState<React.Key[]>([]);
    const [expandedLocationKeys, setExpandedLocationKeys] = useState<Set<string>>(
        () => new Set([ROOT_LOCATION_KEY]),
    );
    const [expandedOrgKeys, setExpandedOrgKeys] = useState<Set<string>>(() => new Set());
    const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);

    const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
    const [editingDept, setEditingDept] = useState<any | null>(null);
    const [isDataIoModalOpen, setIsDataIoModalOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [importPreview, setImportPreview] = useState<{
        totalRows: number;
        validRows: number;
        errors: Array<{ rowNumber: number; message: string }>;
    } | null>(null);
    const [isPreviewingImport, setIsPreviewingImport] = useState(false);
    const [locationImportFile, setLocationImportFile] = useState<File | null>(null);
    const [locationImportPreview, setLocationImportPreview] = useState<LocationImportPreview | null>(null);
    const [isPreviewingLocationImport, setIsPreviewingLocationImport] = useState(false);
    const [isImportingLocations, setIsImportingLocations] = useState(false);
    const locationImportFileInputRef = useRef<HTMLInputElement>(null);
    const [selectedDepartmentKeys, setSelectedDepartmentKeys] = useState<React.Key[]>([]);
    const [isMoveLocationModalOpen, setIsMoveLocationModalOpen] = useState(false);
    const [moveTargetLocationId, setMoveTargetLocationId] = useState<number | undefined>();
    const [movePreview, setMovePreview] = useState<{
        targetLocationName: string;
        departments: Array<{ id: number; code: string; name: string; sourceLocationName: string; memberCount: number; childCount: number }>;
    } | null>(null);
    const [isLoadingMovePreview, setIsLoadingMovePreview] = useState(false);
    const [isMovingDepartments, setIsMovingDepartments] = useState(false);
    const [historyDepartment, setHistoryDepartment] = useState<any | null>(null);
    const [departmentHistory, setDepartmentHistory] = useState<any[]>([]);
    const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
    const [editingLocation, setEditingLocation] = useState<LocationDTO | null>(null);
    const importFileInputRef = useRef<HTMLInputElement>(null);

    const [isUserModalOpen, setIsUserModalOpen] = useState<boolean>(false);
    const [selectedDeptForUser, setSelectedDeptForUser] = useState<any | null>(null);
    const [selectedTreeUser, setSelectedTreeUser] = useState<UserDTO | null>(null);
    const [randomAssignmentPlan, setRandomAssignmentPlan] = useState<Array<{
        userId: number;
        departmentId: number;
        role: 'TEACHER' | 'STUDENT';
    }> | null>(null);
    const [isRandomAssigning, setIsRandomAssigning] = useState(false);

    const [form] = Form.useForm();
    const [locationForm] = Form.useForm();
    const selectedDepartmentFormLocationId = Form.useWatch('locationId', form);

    const fetchLocations = async () => {
        setLoadingLocations(true);
        setLocationsLoadError(false);
        try {
            setLocations(await locationApi.getAllForDepartmentPage());
        } catch (error: any) {
            console.error('Lỗi tải danh sách địa điểm:', error);
            message.error(error?.response?.data?.message || 'Không thể tải danh sách địa điểm!');
            setLocationsLoadError(true);
            setLocations([]);
        } finally {
            setLoadingLocations(false);
        }
    };

    const locationItems: LocationItem[] = (() => {
        const byId = new Map(locations.map((location) => [Number(location.id), location]));
        const children = new Map<number | null, LocationDTO[]>();
        locations.forEach((location) => {
            const parentId = location.parentId == null || !byId.has(Number(location.parentId))
                ? null
                : Number(location.parentId);
            children.set(parentId, [...(children.get(parentId) ?? []), location]);
        });
        const result: LocationItem[] = [ROOT_LOCATION];
        const visited = new Set<number>();
        const appendChildren = (parentId: number | null, depth: number) => {
            (children.get(parentId) ?? []).forEach((location) => {
                const id = Number(location.id);
                if (visited.has(id)) return;
                visited.add(id);
                result.push({
                    id,
                    name: location.name,
                    code: location.code,
                    parentId: location.parentId != null && byId.has(Number(location.parentId))
                        ? Number(location.parentId)
                        : null,
                    depth,
                });
                appendChildren(id, depth + 1);
            });
        };
        appendChildren(null, 0);
        locations.forEach((location) => {
            const id = Number(location.id);
            if (visited.has(id)) return;
            visited.add(id);
            result.push({
                id,
                name: location.name,
                code: location.code,
                parentId: null,
                depth: 0,
            });
            appendChildren(id, 1);
        });
        return result;
    })();
    const toggleLocationExpanded = (key: string) => {
        setExpandedLocationKeys((current) => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };
    const locationParentTreeData = (() => {
        const byId = new Map(locations.map((location) => [Number(location.id), location]));
        const childrenByParent = new Map<number | null, LocationDTO[]>();
        locations.forEach((location) => {
            const parentId = location.parentId == null || !byId.has(Number(location.parentId))
                ? null
                : Number(location.parentId);
            childrenByParent.set(parentId, [...(childrenByParent.get(parentId) ?? []), location]);
        });

        const disabledIds = new Set<number>();
        if (editingLocation) {
            const pending = [Number(editingLocation.id)];
            while (pending.length > 0) {
                const currentId = pending.pop()!;
                if (disabledIds.has(currentId)) continue;
                disabledIds.add(currentId);
                (childrenByParent.get(currentId) ?? []).forEach((child) => pending.push(Number(child.id)));
            }
        }

        const visited = new Set<number>();
        const buildNode = (location: LocationDTO): Record<string, unknown> | null => {
            const id = Number(location.id);
            if (visited.has(id)) return null;
            visited.add(id);
            return {
                title: `${location.name} (${location.code})`,
                value: id,
                key: String(id),
                disabled: disabledIds.has(id),
                children: (childrenByParent.get(id) ?? [])
                    .map(buildNode)
                    .filter((node): node is Record<string, unknown> => node !== null),
            };
        };

        const rootNodes = locations
            .filter((location) => location.parentId == null || !byId.has(Number(location.parentId)))
            .map(buildNode)
            .filter((node): node is Record<string, unknown> => node !== null);
        locations.forEach((location) => {
            if (!visited.has(Number(location.id))) {
                const node = buildNode(location);
                if (node) rootNodes.push(node);
            }
        });

        return [
            {
                title: 'Không có địa điểm cha (địa điểm cấp cao nhất)',
                value: ROOT_LOCATION_PARENT,
                key: ROOT_LOCATION_PARENT,
            },
            ...rootNodes,
        ];
    })();

    useEffect(() => {
        void fetchLocations();
    }, []);

    const fetchDepartments = async () => {
        setLoading(true);
        setDepartmentsLoadError(false);
        try {
            const [allDepartments, users, roles] = await Promise.all([
                (async () => {
                    const results: any[] = [];
                    let page = 0;
                    let hasNext: boolean;
                    do {
                        const response = await departmentApi.getPage({ page, size: 500 });
                        results.push(...response.content);
                        hasNext = response.hasNext;
                        page += 1;
                    } while (hasNext);
                    return results;
                })(),
                userApi.getAll(),
                (async () => {
                    const results: RoleDTO[] = [];
                    let page = 0;
                    let hasNext: boolean;
                    do {
                        const response = await roleApi.getPage({ page, size: 500 });
                        results.push(...response.content);
                        hasNext = response.hasNext;
                        page += 1;
                    } while (hasNext);
                    return results;
                })(),
            ]);
            const userCounts = new Map<number, number>();
            users.forEach((user) => user.departmentIds?.forEach((departmentId) => {
                const id = Number(departmentId);
                userCounts.set(id, (userCounts.get(id) ?? 0) + 1);
            }));
            setUsers(users);
            setRoles(roles);
            setDepartments(allDepartments.map((department) => ({
                ...department,
                userCount: userCounts.get(Number(department.id)) ?? 0,
            })));
        } catch (error: any) {
            console.error('Lỗi tải danh sách phòng ban:', error);
            message.error(error?.response?.data?.message || 'Không thể tải danh sách phòng ban!');
            setDepartmentsLoadError(true);
            setDepartments([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        void fetchDepartments();
    }, []);

    const handleSubmitForm = async (values: any) => {
        try {
            const payload = {
                id: editingDept?.id,
                code: values.code?.trim(),
                name: values.name?.trim(),
                parentDepartmentId: values.parentDepartmentId ?? null,
                locationId: values.locationId ?? editingDept?.locationId,
                status: values.status || 'ACTIVE',
                isActive: (values.status || 'ACTIVE') === 'ACTIVE',
            };

            const save = async () => {
                if (editingDept) {
                    await departmentApi.update(String(editingDept.id), payload);
                    message.success('Cập nhật phòng ban thành công!');
                } else {
                    await departmentApi.create(payload);
                    message.success('Thêm mới phòng ban thành công!');
                }
                setIsModalOpen(false);
                form.resetFields();
                await fetchDepartments();
            };

            if (editingDept) {
                const oldStatus = String(editingDept.status ?? 'ACTIVE').toUpperCase();
                const newStatus = String(payload.status).toUpperCase();
                if (oldStatus === 'ACTIVE' && newStatus === 'INACTIVE') {
                    const impact = await departmentApi.getImpact(Number(editingDept.id));
                    Modal.confirm({
                        title: 'Ảnh hưởng khi ngừng hoạt động phòng ban',
                        content: (
                            <div>
                                <p>Phòng ban con/cháu: {impact.descendants.length}</p>
                                <p>Thành viên đang thuộc phòng ban: {impact.members.length}</p>
                                {impact.descendants.length > 0 && <p>{impact.descendants.map((item) => `${item.code} - ${item.name}`).join(', ')}</p>}
                                {impact.members.length > 0 && <p>{impact.members.map((item) => `${item.name} (${item.email})`).join(', ')}</p>}
                            </div>
                        ),
                        okText: 'Tiếp tục ngừng hoạt động',
                        cancelText: 'Hủy',
                        onOk: save,
                    });
                    return;
                }
            }
            await save();
        } catch (error: any) {
            const errMsg =
                error?.response?.data?.message ||
                error?.response?.data?.errors?.[0]?.message ||
                'Thao tác thất bại!';
            message.error(errMsg);
        }
    };

    const handleExportDepartments = async () => {
        setIsExporting(true);
        try {
            const exportResponse = await departmentApi.export('EXCEL');
            const file = exportResponse instanceof Blob
                ? exportResponse
                : (exportResponse as unknown as { data: Blob }).data;
            const url = URL.createObjectURL(file);
            const link = document.createElement('a');
            link.href = url;
            link.download = `departments_${new Date().toISOString().slice(0, 10)}.xlsx`;
            link.click();
            URL.revokeObjectURL(url);
            message.success('Xuất file Excel thành công!');
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể xuất file Excel!');
        } finally {
            setIsExporting(false);
        }
    };

    const handleDownloadImportTemplate = () => {
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([DEPARTMENT_IMPORT_HEADERS]), 'Departments');
        XLSX.writeFile(workbook, 'department_import_template.xlsx');
    };

    const handleDownloadLocationImportTemplate = () => {
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([LOCATION_IMPORT_HEADERS]), 'Locations');
        XLSX.writeFile(workbook, 'location_import_template.xlsx');
    };

    const handlePreviewLocationImport = async (file?: File) => {
        setLocationImportFile(file ?? null);
        setLocationImportPreview(null);
        if (!file) return;
        if (!/\.(xlsx|xls)$/i.test(file.name)) {
            message.error('Vui lòng chọn file Excel định dạng .xlsx hoặc .xls!');
            return;
        }
        setIsPreviewingLocationImport(true);
        try {
            setLocationImportPreview(await locationApi.previewImportForDepartmentPage(file));
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể kiểm tra file Location.');
        } finally {
            setIsPreviewingLocationImport(false);
        }
    };

    const handleDownloadLocationImportErrors = () => {
        if (!locationImportPreview?.errors.length) return;
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(
            workbook,
            XLSX.utils.aoa_to_sheet([
                ['Dòng', 'Lỗi'],
                ...locationImportPreview.errors.map((error) => [error.rowNumber, error.message]),
            ]),
            'Import errors',
        );
        XLSX.writeFile(workbook, 'location_import_errors.xlsx');
    };

    const handleImportLocations = async () => {
        if (!locationImportFile || !locationImportPreview || locationImportPreview.errors.length > 0) return;
        setIsImportingLocations(true);
        try {
            const result = await locationApi.importForDepartmentPage(locationImportFile);
            if (result.failureCount > 0) {
                message.error(`Không thể import Location: ${result.failureCount} dòng bị lỗi.`);
                return;
            }
            message.success(`Import thành công ${result.successCount} địa điểm.`);
            setLocationImportFile(null);
            setLocationImportPreview(null);
            await fetchLocations();
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể import Location.');
        } finally {
            setIsImportingLocations(false);
        }
    };

    const handlePreviewImport = async (file: File | undefined) => {
        setImportFile(file ?? null);
        setImportPreview(null);
        if (!file) return;
        if (!/\.(xlsx|xls)$/i.test(file.name)) {
            message.error('Vui lòng chọn file Excel định dạng .xlsx hoặc .xls!');
            return;
        }
        setIsPreviewingImport(true);
        try {
            setImportPreview(await departmentApi.previewImport(file));
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể kiểm tra file Excel.');
        } finally {
            setIsPreviewingImport(false);
        }
    };

    const handleDownloadImportErrors = () => {
        if (!importPreview?.errors.length) return;
        const workbook = XLSX.utils.book_new();
        const rows = [
            ['Dòng', 'Lỗi'],
            ...importPreview.errors.map((error) => [error.rowNumber, error.message]),
        ];
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Import errors');
        XLSX.writeFile(workbook, 'department_import_errors.xlsx');
    };

    const handleOpenHistory = async (department: any) => {
        try {
            setDepartmentHistory(await departmentApi.getHistory(Number(department.id)));
            setHistoryDepartment(department);
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể tải lịch sử thay đổi.');
        }
    };

    const renderDepartmentAuditSnapshot = (value?: string, departmentId?: number) => {
        if (!value) return '--';
        let snapshot: Record<string, unknown>;
        try {
            snapshot = JSON.parse(value);
        } catch {
            return <span className="text-red-600">Không đọc được dữ liệu lịch sử</span>;
        }

        let position = typeof snapshot.position === 'string' ? snapshot.position : '';
        if (!position) {
            const departmentName = String(
                snapshot.name ??
                departments.find((department) => Number(department.id) === departmentId)?.name ??
                '',
            );
            const departmentPath: string[] = [];
            let parentId = snapshot.parentDepartmentId == null || snapshot.parentDepartmentId === ''
                ? null
                : Number(snapshot.parentDepartmentId);
            const visited = new Set<number>();
            while (parentId != null && !visited.has(parentId)) {
                visited.add(parentId);
                const parent = departments.find((department) => Number(department.id) === parentId);
                if (!parent) break;
                departmentPath.push(String(parent.name));
                parentId = parent.parentDepartmentId == null ? null : Number(parent.parentDepartmentId);
            }
            departmentPath.reverse();
            if (departmentName) departmentPath.push(departmentName);

            const locationId = snapshot.locationId == null || snapshot.locationId === ''
                ? null
                : Number(snapshot.locationId);
            const locationName = locationItems.find((location) => location.id === locationId)?.name
                ?? (locationId == null ? 'Chưa gán địa điểm' : 'Địa điểm không còn tồn tại');
            position = [locationName, ...departmentPath].join(' > ');
        }

        return (
            <div className="max-w-xs whitespace-normal text-xs">
                <div><span className="font-medium">Vị trí:</span> {position}</div>
                {snapshot.status != null && (
                    <div className="mt-1">
                        <span className="font-medium">Trạng thái:</span>{' '}
                        {snapshot.status === 'ACTIVE' ? 'Đang hoạt động' : snapshot.status === 'INACTIVE' ? 'Ngừng hoạt động' : String(snapshot.status)}
                    </div>
                )}
            </div>
        );
    };

    const handleOpenLocationForm = (location?: LocationDTO) => {
        setEditingLocation(location ?? null);
        locationForm.resetFields();
        locationForm.setFieldsValue({
            ...(location ?? { status: 'ACTIVE' }),
            parentId: location?.parentId ?? ROOT_LOCATION_PARENT,
        });
        setIsLocationModalOpen(true);
    };

    const handleSaveLocation = async (values: any) => {
        const payload = {
            code: values.code.trim(),
            name: values.name.trim(),
            parentId: values.parentId === ROOT_LOCATION_PARENT ? null : values.parentId ?? null,
            status: values.status,
        };
        try {
            if (editingLocation) {
                await locationApi.updateForDepartmentPage(editingLocation.id, payload);
                message.success('Cập nhật địa điểm thành công.');
            } else {
                await locationApi.createForDepartmentPage(payload);
                message.success('Tạo địa điểm thành công.');
            }
            setIsLocationModalOpen(false);
            await fetchLocations();
            await fetchDepartments();
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể lưu địa điểm.');
        }
    };

    const handleImportDepartments = async () => {
        if (!importFile) {
            message.error('Vui lòng chọn file Excel!');
            return;
        }
        if (!/\.(xlsx|xls)$/i.test(importFile.name)) {
            message.error('Vui lòng chọn file Excel định dạng .xlsx hoặc .xls!');
            return;
        }
        if (!importPreview) {
            message.error('Hãy chờ kiểm tra file Excel hoàn tất trước khi import.');
            return;
        }
        if (importPreview.errors.length > 0) {
            message.error('File còn lỗi. Tải báo cáo lỗi, sửa file rồi kiểm tra lại trước khi import.');
            return;
        }
        setIsImporting(true);
        try {
            const result = await departmentApi.importLocationDepartment(importFile);
            if (result.failureCount > 0) {
                message.warning(`Import thành công ${result.successCount} dòng, thất bại ${result.failureCount} dòng.`);
                setImportPreview({
                    totalRows: result.successCount + result.failureCount,
                    validRows: result.successCount,
                    errors: result.errors.map((error) => ({ rowNumber: error.rowNumber, message: error.message })),
                });
                return;
            } else {
                message.success(`Import thành công ${result.successCount} dòng.`);
            }
            setImportFile(null);
            setImportPreview(null);
            setIsDataIoModalOpen(false);
            await fetchDepartments();
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể import file Excel!');
        } finally {
            setIsImporting(false);
        }
    };

    const handlePreviewDepartmentMove = async () => {
        if (selectedDepartmentKeys.length === 0 || !moveTargetLocationId) {
            message.error('Hãy chọn phòng ban và Location đích.');
            return;
        }
        setIsLoadingMovePreview(true);
        try {
            const preview = await departmentApi.previewLocationMove({
                departmentIds: selectedDepartmentKeys.map(Number),
                targetLocationId: moveTargetLocationId,
            });
            setMovePreview(preview);
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể xem trước việc chuyển Location.');
        } finally {
            setIsLoadingMovePreview(false);
        }
    };

    const handleMoveDepartments = async () => {
        if (!movePreview || !moveTargetLocationId) {
            message.error('Hãy xem trước ảnh hưởng trước khi xác nhận.');
            return;
        }
        setIsMovingDepartments(true);
        try {
            const movedCount = await departmentApi.moveLocation({
                departmentIds: selectedDepartmentKeys.map(Number),
                targetLocationId: moveTargetLocationId,
            });
            message.success(`Đã chuyển ${movedCount} phòng ban.`);
            setSelectedDepartmentKeys([]);
            setMovePreview(null);
            setIsMoveLocationModalOpen(false);
            await fetchDepartments();
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể chuyển phòng ban.');
        } finally {
            setIsMovingDepartments(false);
        }
    };

    const handleDelete = async (record: any) => {
        try {
            const impact = await departmentApi.getImpact(Number(record.id));
            const impacted = impact.descendants.length > 0 || impact.members.length > 0;
            Modal.confirm({
                title: 'Ảnh hưởng khi xóa phòng ban',
                content: (
                    <div>
                        <p>{record.code} - {record.name}</p>
                        <p>Phòng ban con/cháu: {impact.descendants.length}</p>
                        <p>Thành viên đang thuộc phòng ban: {impact.members.length}</p>
                        {impact.descendants.length > 0 && (
                            <p>{impact.descendants.map((item) => `${item.code} - ${item.name}`).join(', ')}</p>
                        )}
                        {impact.members.length > 0 && (
                            <p>{impact.members.map((item) => `${item.name} (${item.email})`).join(', ')}</p>
                        )}
                        {impacted && <p className="text-red-600">Hãy chuyển phòng ban con và thành viên trước khi xóa.</p>}
                    </div>
                ),
                okText: impacted ? 'Đã hiểu' : 'Xóa phòng ban',
                okType: impacted ? 'default' : 'danger',
                cancelText: impacted ? undefined : 'Hủy',
                onOk: impacted ? undefined : async () => {
                    try {
                        await departmentApi.delete(String(record.id));
                        message.success('Xóa phòng ban thành công!');
                        await fetchDepartments();
                    } catch (error: any) {
                        message.error(error?.response?.data?.message || 'Không thể xóa phòng ban này!');
                    }
                },
            });
        } catch (err: any) {
            message.error(err?.response?.data?.message || 'Không thể kiểm tra ảnh hưởng của phòng ban!');
        }
    };

    const handleLocationDelete = async (location: LocationDTO) => {
        const loadingKey = `location-impact-${location.id}`;
        message.loading({ content: 'Đang kiểm tra ảnh hưởng địa điểm...', key: loadingKey, duration: 0 });
        try {
            const impact = await locationApi.getImpactForDepartmentPage(location.id);
            message.destroy(loadingKey);
            const blocked = impact.childLocations.length > 0 || impact.departments.length > 0;
            Modal.confirm({
                title: `Ảnh hưởng khi xóa ${location.name}`,
                content: (
                    <div>
                        <p>Địa điểm con: {impact.childLocations.length}</p>
                        <p>Phòng ban tại địa điểm: {impact.departments.length}</p>
                        {impact.childLocations.length > 0 && <p>{impact.childLocations.map((item) => `${item.code} - ${item.name}`).join(', ')}</p>}
                        {impact.departments.length > 0 && <p>{impact.departments.map((item) => `${item.code} - ${item.name}`).join(', ')}</p>}
                        {blocked && <p className="text-red-600">Hãy chuyển các mục liên quan trước khi xóa địa điểm.</p>}
                    </div>
                ),
                okText: blocked ? 'Đã hiểu' : 'Xóa địa điểm',
                okType: blocked ? 'default' : 'danger',
                cancelText: blocked ? undefined : 'Hủy',
                onOk: blocked ? undefined : async () => {
                    try {
                        await locationApi.deleteForDepartmentPage(location.id);
                        message.success('Đã xóa địa điểm.');
                        await fetchLocations();
                    } catch (error: any) {
                        message.error(error?.response?.data?.message || 'Không thể xóa địa điểm.');
                    }
                },
            });
        } catch (error: any) {
            message.destroy(loadingKey);
            message.error(error?.response?.data?.message || 'Không thể kiểm tra ảnh hưởng địa điểm.');
        }
    };

    const roleById = new Map(roles.map((role) => [Number(role.id), role.name ?? `Role ${role.id}`]));
    const adminDepartmentIds = new Set<number>();
    users.forEach((user) => {
        const isAdmin = (user.roleIds ?? []).some((roleId) =>
            (roleById.get(Number(roleId)) ?? '').trim().toUpperCase().replace(/^ROLE_/, '') === 'ADMIN',
        );
        if (isAdmin) {
            user.departmentIds?.forEach((departmentId) => adminDepartmentIds.add(Number(departmentId)));
        }
    });
    const activeDepartmentsMissingAdmin = departments.filter(
        (department) => department.status === 'ACTIVE' && !adminDepartmentIds.has(Number(department.id)),
    );

    const columns = [
        {
            title: 'Mã',
            dataIndex: 'code',
            key: 'code',
            render: (code: string) => <span className="font-semibold text-slate-700">{code}</span>,
        },
        {
            title: 'Tên',
            dataIndex: 'name',
            key: 'name',
            render: (name: string, record: any) => (
                <Space size={8}>
                    <span>{name}</span>
                    {record.status === 'ACTIVE' && !adminDepartmentIds.has(Number(record.id)) && (
                        <Tag color="orange" className="!m-0 !rounded-full">Chưa có Admin</Tag>
                    )}
                </Space>
            ),
        },
        {
            title: 'Địa điểm',
            dataIndex: 'locationName',
            key: 'locationName',
            render: (_locationName: string, record: any) =>
                locationItems.find((location) => location.id === Number(record.locationId))?.name || 'Chưa gán',
        },
        {
            title: 'Phòng ban cha',
            dataIndex: 'parentDepartmentName',
            key: 'parentDepartmentName',
            render: (parentName: string) => <span className="text-slate-500">{parentName || '--'}</span>,
        },
        {
            title: 'Thành viên',
            dataIndex: 'userCount',
            key: 'userCount',
            render: (count: number) => <span className="text-slate-500">{count ?? 0}</span>,
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            render: (status: string) => (
                <Tag
                    color={status === 'ACTIVE' ? '#e6f4ea' : '#fce8e6'}
                    style={{
                        color: status === 'ACTIVE' ? '#137333' : '#c5221f',
                        borderRadius: '12px',
                        border: 'none',
                        padding: '2px 12px',
                    }}
                >
                    {status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                </Tag>
            ),
        },
        {
            title: '',
            key: 'action',
            width: 48,
            render: (_: any, record: any) => (
                <Dropdown
                    menu={{
                        items: [
                            {
                                key: 'assign-user',
                                icon: <UserAddOutlined />,
                                label: 'Quản lý thành viên',
                                onClick: () => {
                                    setSelectedDeptForUser(record);
                                    setIsUserModalOpen(true);
                                },
                            },
                            { type: 'divider' },
                            {
                                key: 'edit',
                                icon: <EditOutlined />,
                                label: 'Chỉnh sửa',
                                onClick: () => {
                                    setEditingDept(record);
                                    form.setFieldsValue({
                                        code: record.code,
                                        name: record.name,
                                        locationId: record.locationId,
                                        parentDepartmentId: record.parentDepartmentId ?? undefined,
                                        status: record.status || 'ACTIVE',
                                    });
                                    setIsModalOpen(true);
                                },
                            },
                            {
                                key: 'history',
                                icon: <HistoryOutlined />,
                                label: 'Lịch sử thay đổi',
                                onClick: () => void handleOpenHistory(record),
                            },
                            {
                                key: 'delete',
                                icon: <DeleteOutlined />,
                                label: 'Xóa',
                                danger: true,
                                onClick: () => handleDelete(record),
                            },
                        ],
                    }}
                    trigger={['click']}
                >
                    <Button type="text" icon={<MoreOutlined />} />
                </Dropdown>
            ),
        },
    ];

    const departmentById = new Map(departments.map((department) => [String(department.id), department]));
    const getDepartmentLevel = (department: any) => {
        let level = 1;
        let parentId = department.parentDepartmentId;
        const visited = new Set([String(department.id)]);
        while (parentId != null) {
            const parentKey = String(parentId);
            if (visited.has(parentKey)) break;
            visited.add(parentKey);
            const parent = departmentById.get(parentKey);
            if (!parent) break;
            level += 1;
            parentId = parent.parentDepartmentId;
        }
        return level;
    };

    const keyword = searchText.trim().toLocaleLowerCase();
    const matchingDepartments = departments.filter((department) => {
        const matchLocation =
            selectedLocationId === null || Number(department.locationId) === selectedLocationId;
        const matchSearch =
            !keyword ||
            department.name?.toLocaleLowerCase().includes(keyword) ||
            department.code?.toLocaleLowerCase().includes(keyword);
        const matchStatus = !statusFilter || department.status === statusFilter;
        const level = getDepartmentLevel(department);
        const matchLevel =
            !levelFilter ||
            (levelFilter === '3+' ? level >= 3 : level === Number(levelFilter));
        const matchAdmin = !missingAdminOnly ||
            (department.status === 'ACTIVE' && !adminDepartmentIds.has(Number(department.id)));
        return matchLocation && matchSearch && matchStatus && matchLevel && matchAdmin;
    });

    const visibleDepartmentIds = new Set(matchingDepartments.map((department) => String(department.id)));
    const contextDepartmentIds = new Set<string>();
    if (!keyword) {
        matchingDepartments.forEach((department) => {
            let parentId = department.parentDepartmentId;
            const visited = new Set([String(department.id)]);
            while (parentId != null) {
                const parentKey = String(parentId);
                if (visited.has(parentKey)) break;
                visited.add(parentKey);
                const parent = departmentById.get(parentKey);
                if (!parent) break;
                if (
                    selectedLocationId !== null &&
                    Number(parent.locationId) !== selectedLocationId
                ) {
                    break;
                }
                visibleDepartmentIds.add(parentKey);
                contextDepartmentIds.add(parentKey);
                parentId = parent.parentDepartmentId;
            }
        });
    }
    const hasDepartmentFilters = Boolean(keyword || statusFilter || levelFilter || missingAdminOnly || selectedLocationId !== null);
    useEffect(() => {
        setExpandedDepartmentKeys(hasDepartmentFilters ? Array.from(contextDepartmentIds) : []);
    }, [hasDepartmentFilters, keyword, statusFilter, levelFilter, missingAdminOnly, selectedLocationId, departments]);

    const departmentRows = departments
        .filter((department) => visibleDepartmentIds.has(String(department.id)))
        .map((department) => ({ ...department, children: [] as any[] }));
    const visibleDepartmentById = new Map(departmentRows.map((department) => [String(department.id), department]));
    const departmentTree = departmentRows.filter((department) => {
        const parent = department.parentDepartmentId
            ? visibleDepartmentById.get(String(department.parentDepartmentId))
            : undefined;
        if (parent && parent.id !== department.id) {
            parent.children.push(department);
            return false;
        }
        return true;
    });
    const locationStatistics = locations.filter((location) => location.parentId != null).map((location) => {
        const locationDepartments = departments.filter(
            (department) => Number(department.locationId) === Number(location.id),
        );
        return {
            id: location.id,
            name: location.name,
            departmentCount: locationDepartments.length,
        };
    });
    const selectedLocation = locationItems.find((location) => location.id === selectedLocationId);
    const excludedParentDepartmentIds = new Set<number>();
    if (editingDept?.id != null) {
        const pendingDepartmentIds = [Number(editingDept.id)];
        while (pendingDepartmentIds.length > 0) {
            const currentId = pendingDepartmentIds.pop()!;
            if (excludedParentDepartmentIds.has(currentId)) continue;
            excludedParentDepartmentIds.add(currentId);
            departments
                .filter((department) => Number(department.parentDepartmentId) === currentId)
                .forEach((department) => pendingDepartmentIds.push(Number(department.id)));
        }
    }
    const availableParentDepartments = selectedDepartmentFormLocationId == null
        ? []
        : departments.filter((department) =>
            Number(department.locationId) === Number(selectedDepartmentFormLocationId)
            && !excludedParentDepartmentIds.has(Number(department.id)),
        );
    const activeDepartmentCount = departments.filter((department) => department.status === 'ACTIVE').length;
    const orgDepartmentsByLocation = new Map<number, any[]>();
    const unassignedDepartments: any[] = [];
    departments.forEach((department) => {
        const locationId = department.locationId == null ? null : Number(department.locationId);
        if (locationId == null) {
            unassignedDepartments.push(department);
            return;
        }
        orgDepartmentsByLocation.set(locationId, [
            ...(orgDepartmentsByLocation.get(locationId) ?? []),
            department,
        ]);
    });
    const orgUsersByDepartment = new Map<number, UserDTO[]>();
    users.forEach((user) => {
        user.departmentIds?.forEach((departmentId) => {
            const id = Number(departmentId);
            orgUsersByDepartment.set(id, [...(orgUsersByDepartment.get(id) ?? []), user]);
        });
    });
    const assignmentTargets = departments.filter((department) => department.status === 'ACTIVE');
    const getUserRoleTypes = (user: UserDTO) => new Set(
        (user.roleIds ?? [])
            .map((roleId) => (roleById.get(Number(roleId)) ?? '').trim().toUpperCase().replace(/^ROLE_/, ''))
            .filter((roleName) => roleName === 'ADMIN' || roleName === 'TEACHER' || roleName === 'STUDENT'),
    );
    const getUserRolePriority = (user: UserDTO) => {
        const roleTypes = getUserRoleTypes(user);
        if (roleTypes.has('ADMIN')) return 0;
        if (roleTypes.has('TEACHER')) return 1;
        if (roleTypes.has('STUDENT')) return 2;
        return 3;
    };
    const unassignedUsers = users.filter((user) => !user.departmentIds?.length);
    const eligibleUnassignedUsers = unassignedUsers.filter((user) => {
        const roleTypes = getUserRoleTypes(user);
        return !roleTypes.has('ADMIN') && (roleTypes.has('TEACHER') !== roleTypes.has('STUDENT'));
    });
    const skippedAdminCount = unassignedUsers.filter((user) => getUserRoleTypes(user).has('ADMIN')).length;
    const ambiguousRoleCount = unassignedUsers.filter((user) => {
        const roleTypes = getUserRoleTypes(user);
        return !roleTypes.has('ADMIN') && roleTypes.has('TEACHER') && roleTypes.has('STUDENT');
    }).length;
    const eligibleTeacherCount = eligibleUnassignedUsers.filter((user) => getUserRoleTypes(user).has('TEACHER')).length;
    const eligibleStudentCount = eligibleUnassignedUsers.filter((user) => getUserRoleTypes(user).has('STUDENT')).length;
    const assignmentPreviewCounts = new Map<number, { teachers: number; students: number }>();
    randomAssignmentPlan?.forEach(({ departmentId, role }) => {
        const counts = assignmentPreviewCounts.get(departmentId) ?? { teachers: 0, students: 0 };
        if (role === 'TEACHER') counts.teachers += 1;
        else counts.students += 1;
        assignmentPreviewCounts.set(departmentId, counts);
    });
    const actualLocationItems = locationItems.filter((location) => !location.isRoot && location.id !== null);
    const activeChildLocations = locations.filter(
        (location) => location.parentId != null && location.status === 'ACTIVE',
    );
    const toggleOrgNode = (key: string) => {
        setExpandedOrgKeys((current) => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };
    const handlePrepareRandomAssignment = () => {
        if (eligibleUnassignedUsers.length === 0) {
            message.info('Không có Teacher hoặc Student chưa được gán phòng ban để phân bổ.');
            return;
        }
        if (assignmentTargets.length === 0) {
            message.warning('Cần có ít nhất một phòng ban đang hoạt động để phân bổ user.');
            return;
        }

        const shuffle = <T,>(items: T[]) => {
            for (let index = items.length - 1; index > 0; index -= 1) {
                const randomIndex = Math.floor(Math.random() * (index + 1));
                [items[index], items[randomIndex]] = [items[randomIndex], items[index]];
            }
            return items;
        };
        const teachers = shuffle(eligibleUnassignedUsers.filter((user) => getUserRoleTypes(user).has('TEACHER')));
        const students = shuffle(eligibleUnassignedUsers.filter((user) => getUserRoleTypes(user).has('STUDENT')));
        const shuffledDepartments = shuffle([...assignmentTargets]);
        const createRoleAssignments = (roleUsers: UserDTO[], role: 'TEACHER' | 'STUDENT') =>
            roleUsers.map((user, index) => ({
                userId: Number(user.id),
                departmentId: Number(shuffledDepartments[index % shuffledDepartments.length].id),
                role,
            }));

        setRandomAssignmentPlan([
            ...createRoleAssignments(teachers, 'TEACHER'),
            ...createRoleAssignments(students, 'STUDENT'),
        ]);
    };

    const handleConfirmRandomAssignment = async () => {
        if (!randomAssignmentPlan) return;
        setIsRandomAssigning(true);
        const userById = new Map(users.map((user) => [Number(user.id), user]));
        let failedCount = 0;
        try {
            for (let offset = 0; offset < randomAssignmentPlan.length; offset += 10) {
                const batch = randomAssignmentPlan.slice(offset, offset + 10);
                const results = await Promise.allSettled(batch.map(({ userId, departmentId }) => {
                    if (!userById.has(userId)) {
                        return Promise.reject(new Error(`Không tìm thấy user ID ${userId}`));
                    }
                    return userApi.update(String(userId), { departmentIds: [departmentId] });
                }));
                results.forEach((result) => {
                    if (result.status === 'rejected') {
                        failedCount += 1;
                        console.error('Không thể gán user vào phòng ban:', result.reason);
                    }
                });
            }
            await fetchDepartments();
            setRandomAssignmentPlan(null);
            if (failedCount > 0) {
                message.warning(`Đã phân bổ một phần; ${randomAssignmentPlan.length - failedCount} user thành công, ${failedCount} user thất bại.`);
            } else {
                message.success(`Đã phân bổ ${eligibleTeacherCount} Teacher và ${eligibleStudentCount} Student vào các phòng ban đang hoạt động.`);
            }
        } catch (error: any) {
            message.error(error?.response?.data?.message || 'Không thể hoàn tất phân bổ user.');
        } finally {
            setIsRandomAssigning(false);
        }
    };

    const renderDepartmentMembers = (department: any, depth: number) => {
        const departmentId = Number(department.id);
        const members = orgUsersByDepartment.get(departmentId) ?? [];
        const sortedMembers = [...members].sort(
            (left, right) => getUserRolePriority(left) - getUserRolePriority(right),
        );
        const key = `department-${departmentId}`;
        const isExpanded = expandedOrgKeys.has(key);
        const roleNames = (user: UserDTO) =>
            user.roleIds?.map((roleId) => roleById.get(Number(roleId)) ?? `Role ${roleId}`).join(', ') || '--';
        const formatUserDate = (value?: string) =>
            value ? new Date(value).toLocaleString() : '--';
        return (
            <div key={key}>
                <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-lg py-2 pr-3 text-left text-sm text-slate-700 hover:bg-blue-50/60"
                    style={{ paddingLeft: 16 + depth * 24 }}
                    onClick={() => toggleOrgNode(key)}
                >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-600">
                        {isExpanded ? <DownOutlined /> : <RightOutlined />}
                    </span>
                    <ApartmentOutlined className="text-blue-600" />
                    <span className="min-w-0 flex-1 truncate font-medium">
                        {department.name}
                        {department.code && <span className="ml-2 text-xs font-normal text-slate-400">{department.code}</span>}
                    </span>
                    {department.status === 'ACTIVE' && !adminDepartmentIds.has(departmentId) && (
                        <Tag color="orange" className="!m-0 !rounded-full">Chưa có Admin</Tag>
                    )}
                    <Tag className="!m-0 !rounded-full">{members.length} user</Tag>
                </button>
                {isExpanded && (
                    <div className="ml-7 space-y-2 border-l border-emerald-200 py-2 pl-3" style={{ marginLeft: 40 + depth * 24 }}>
                        {members.length === 0 && (
                            <div className="rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-500">
                                Chưa có user trong phòng ban này.
                            </div>
                        )}
                        {sortedMembers.map((user) => (
                            <button
                                type="button"
                                key={`user-${user.id}-${departmentId}`}
                                className="block w-full rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-left transition-colors hover:border-emerald-200 hover:bg-emerald-50/50 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                                onClick={() => setSelectedTreeUser(user)}
                            >
                                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                                    <UserOutlined className="text-emerald-600" />
                                    <span className="truncate">
                                        {[user.firstName, user.lastName].filter(Boolean).join(' ') || user.username || user.email || `User ${user.id}`}
                                    </span>
                                    {user.status && (
                                        <Tag color={user.status === 'ACTIVE' ? 'green' : user.status === 'LOCKED' ? 'red' : 'default'} className="!m-0 !rounded-full">
                                            {user.status === 'ACTIVE' ? 'Hoạt động' : user.status === 'LOCKED' ? 'Bị khóa' : 'Ngừng hoạt động'}
                                        </Tag>
                                    )}
                                </div>
                                <div className="mt-1 grid grid-cols-1 gap-x-4 gap-y-1 pl-6 text-xs text-slate-500 sm:grid-cols-2 xl:grid-cols-3">
                                    <span className="truncate" title={String(user.id)}>ID: {user.id ?? '--'}</span>
                                    <span className="truncate" title={user.username}>Username: {user.username || '--'}</span>
                                    <span className="truncate" title={user.employeeCode}>Mã nhân viên: {user.employeeCode || '--'}</span>
                                    <span className="truncate" title={user.email}>Email: {user.email || '--'}</span>
                                    <span className="truncate" title={user.phone}>Điện thoại: {user.phone || '--'}</span>
                                    <span className="truncate" title={roleNames(user)}>Vai trò: {roleNames(user)}</span>
                                    <span className="truncate" title={formatUserDate(user.lastLoginAt)}>Đăng nhập gần nhất: {formatUserDate(user.lastLoginAt)}</span>
                                    <span className="truncate" title={formatUserDate(user.createdAt)}>Ngày tạo: {formatUserDate(user.createdAt)}</span>
                                    <span className="truncate" title={formatUserDate(user.updatedAt)}>Cập nhật: {formatUserDate(user.updatedAt)}</span>
                                    {user.description && <span className="truncate sm:col-span-2" title={user.description}>Mô tả: {user.description}</span>}
                                </div>
                                <span className="mt-2 block pl-6 text-xs font-medium text-emerald-700">Bấm để xem chi tiết đầy đủ</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>
        );
    };
    const renderLocationOrgNode = (location: LocationItem, depth = 0): React.ReactNode => {
        const isRoot = location.isRoot === true;
        const locationId = location.id === null ? null : Number(location.id);
        const children = actualLocationItems.filter((item) =>
            locationId === null ? item.parentId === null : item.parentId === locationId,
        );
        const locationDepartments = locationId === null || location.parentId == null
            ? []
            : orgDepartmentsByLocation.get(locationId) ?? [];
        const hasChildren = children.length > 0 || locationDepartments.length > 0;
        const key = isRoot ? ROOT_LOCATION_KEY : String(locationId);
        const isExpanded = expandedLocationKeys.has(key);
        if (isRoot) {
            return (
                <>
                    {children.map((child) => renderLocationOrgNode(child, depth))}
                    {unassignedDepartments.length > 0 && (
                        <div className="mt-1 border-t border-dashed border-slate-200 pt-1">
                            <div className="flex items-center gap-2 py-2 text-xs font-semibold text-slate-500" style={{ paddingLeft: 16 + depth * 24 }}>
                                <span className="w-7 shrink-0" />
                                Chưa gán địa điểm
                            </div>
                            {unassignedDepartments.map((department) => renderDepartmentMembers(department, depth + 1))}
                        </div>
                    )}
                </>
            );
        }
        return (
            <div key={key} className={depth > 0 ? 'border-l border-slate-200' : ''}>
                <div
                    className={`group flex cursor-pointer items-center gap-2 rounded-lg py-2.5 pr-2 text-sm transition-colors ${
                        selectedLocationId === locationId
                            ? 'bg-orange-50 font-semibold text-orange-700 ring-1 ring-inset ring-orange-200'
                            : 'text-slate-700 hover:bg-orange-50/70'
                    }`}
                    style={{ paddingLeft: 8 + depth * 16 }}
                    onClick={() => {
                        setSelectedLocationId(location.parentId == null ? null : locationId);
                        if (hasChildren) toggleLocationExpanded(key);
                    }}
                >
                    {hasChildren ? (
                        <Button
                            type="text"
                            size="small"
                            className="!h-7 !w-7 !shrink-0 !rounded-md !border !border-orange-200 !bg-orange-50 !p-0 !text-orange-600 hover:!border-orange-400 hover:!bg-orange-100"
                            aria-label={isExpanded ? `Thu gọn ${location.name}` : `Mở rộng ${location.name}`}
                            icon={isExpanded ? <DownOutlined /> : <RightOutlined />}
                            onClick={(event) => {
                                event.stopPropagation();
                                toggleLocationExpanded(key);
                            }}
                        />
                    ) : (
                        <span className="w-7 shrink-0" />
                    )}
                    <HomeOutlined className="text-orange-600" />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                        {location.name}
                    </span>
                    {location.parentId != null && (
                        <span className="whitespace-nowrap text-xs text-slate-500">
                            {locationDepartments.length} phòng ban
                        </span>
                    )}
                    {locationId !== null && (
                        <Space
                            size={2}
                            className="opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                            onClick={(event) => event.stopPropagation()}
                        >
                            <Button
                                type="text"
                                size="small"
                                aria-label={`Sửa ${location.name}`}
                                onClick={() => handleOpenLocationForm(locations.find((item) => Number(item.id) === locationId))}
                            >
                                <EditOutlined />
                            </Button>
                            <Button
                                type="text"
                                size="small"
                                danger
                                aria-label={`Xóa ${location.name}`}
                                onClick={() => {
                                    const source = locations.find((item) => Number(item.id) === locationId);
                                    if (source) void handleLocationDelete(source);
                                }}
                            >
                                <DeleteOutlined />
                            </Button>
                        </Space>
                    )}
                </div>
                {isExpanded && (
                    <div>
                        {children.map((child) => renderLocationOrgNode(child, depth + 1))}
                        {locationDepartments.map((department) => renderDepartmentMembers(department, depth + 1))}
                    </div>
                )}
            </div>
        );
    };

    return (
        <MainLayout>
            <div className="flex flex-col gap-6 font-sans pb-8">
                <section className="overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm">
                    <div className="flex flex-col gap-5 bg-gradient-to-br from-orange-50 via-white to-amber-50/40 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
                        <div className="flex items-start gap-4">
                            <span className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-500 text-xl text-white shadow-lg shadow-orange-200">
                                <HomeOutlined />
                            </span>
                            <div>
                            <Breadcrumb
                                className="mb-2 text-xs text-slate-400"
                                items={[{ title: 'FAMS & LMS' }, { title: 'System' }, { title: 'Địa điểm & Phòng ban' }]}
                            />
                            <h1 className="flex flex-wrap items-center gap-x-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                                <span>Địa điểm</span>
                                <span className="text-orange-500">&amp;</span>
                                <span>Phòng ban</span>
                            </h1>
                            <p className="mt-1 text-sm text-slate-500 sm:text-base">
                                Quản lý cơ cấu tổ chức và người dùng theo địa điểm
                            </p>
                            </div>
                        </div>
                        <Space size="small" wrap>
                            <Button
                                className="!h-10 !rounded-xl !border-slate-200 !bg-white !shadow-sm hover:!border-orange-300 hover:!text-orange-600"
                                icon={<DownloadOutlined />}
                                onClick={() => setIsDataIoModalOpen(true)}
                            >
                                Import / Export
                            </Button>
                        </Space>
                    </div>
                    <Row gutter={[12, 12]} className="border-t border-orange-100/70 bg-white px-5 py-5 sm:px-7">
                        <Col xs={24} sm={8}>
                            <div className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50/80 to-white px-4 py-3.5">
                                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-100 text-lg text-orange-600">
                                    <HomeOutlined />
                                </span>
                                <Statistic title={<span className="font-semibold text-slate-700">Địa điểm</span>} value={locations.length} valueStyle={{ fontSize: 22, fontWeight: 700, color: '#1e293b' }} />
                            </div>
                        </Col>
                        <Col xs={24} sm={8}>
                            <div className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/80 to-white px-4 py-3.5">
                                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-lg text-blue-600">
                                    <ApartmentOutlined />
                                </span>
                                <Statistic title={<span className="font-semibold text-slate-700">Phòng ban</span>} value={departments.length} valueStyle={{ fontSize: 22, fontWeight: 700, color: '#1e293b' }} />
                            </div>
                        </Col>
                        <Col xs={24} sm={8}>
                            <div className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50/80 to-white px-4 py-3.5">
                                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-lg text-emerald-600">
                                    <CheckCircleOutlined />
                                </span>
                                <Statistic title="Đang hoạt động" value={activeDepartmentCount} valueStyle={{ fontSize: 22, fontWeight: 700, color: '#1e293b' }} />
                            </div>
                        </Col>
                    </Row>
                </section>

                <section className="rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-slate-50/70 p-4 shadow-sm sm:p-5">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <div>
                            <h2 className="font-bold text-slate-800">Tổng quan địa điểm</h2>
                            <p className="mt-0.5 text-xs text-slate-500">Chọn địa điểm con để lọc danh sách phòng ban</p>
                        </div>
                        {selectedLocationId !== null && (
                            <Button size="small" type="link" onClick={() => setSelectedLocationId(null)}>
                                Bỏ chọn
                            </Button>
                        )}
                    </div>
                    {loading || loadingLocations ? (
                        <div className="py-4 text-center text-sm text-slate-500">Đang tải thống kê...</div>
                    ) : locationStatistics.length === 0 ? (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu thống kê" />
                    ) : (
                        <div className="flex gap-3 overflow-x-auto pb-2">
                            {locationStatistics.map((statistic) => (
                                <button
                                    type="button"
                                    key={statistic.id}
                                    onClick={() => setSelectedLocationId(statistic.id)}
                                    className={`min-w-[220px] flex-1 rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md ${
                                        selectedLocationId === statistic.id
                                            ? 'border-orange-300 bg-orange-50/80 shadow-sm ring-1 ring-inset ring-orange-200'
                                            : 'border-slate-200 bg-white'
                                    }`}
                                >
                                    <div className="mb-3 flex items-center justify-between gap-2">
                                        <span className="truncate font-semibold text-slate-800">{statistic.name}</span>
                                        {selectedLocationId === statistic.id
                                            ? <Tag color="orange" className="!m-0 !rounded-full">Đang xem</Tag>
                                            : <HomeOutlined className="text-orange-300" />}
                                    </div>
                                    <Statistic title={<span className="text-xs text-slate-500">Phòng ban</span>} value={statistic.departmentCount} valueStyle={{ fontSize: 24, fontWeight: 700, color: '#1e293b' }} />
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                {!loading && !departmentsLoadError && !locationsLoadError && (
                    <Alert
                        type={activeDepartmentsMissingAdmin.length > 0 ? 'warning' : 'success'}
                        showIcon
                        message={activeDepartmentsMissingAdmin.length > 0
                            ? `${activeDepartmentsMissingAdmin.length} Department chưa có Admin phụ trách`
                            : 'Tất cả Department đang hoạt động đã có Admin phụ trách'}
                        description={activeDepartmentsMissingAdmin.length > 0
                            ? 'Bạn có thể xem danh sách và gán Admin thủ công qua chức năng Quản lý thành viên của từng Department.'
                            : undefined}
                        action={activeDepartmentsMissingAdmin.length > 0 ? (
                            <Button
                                size="small"
                                type={missingAdminOnly ? 'primary' : 'default'}
                                onClick={() => {
                                    setMissingAdminOnly(true);
                                    setSearchText('');
                                    setStatusFilter(undefined);
                                    setLevelFilter(undefined);
                                    setSelectedLocationId(null);
                                }}
                            >
                                {missingAdminOnly ? 'Đang lọc' : 'Xem Department'}
                            </Button>
                        ) : undefined}
                        className="!rounded-xl"
                    />
                )}

                <Row gutter={[16, 16]}>
                    <Col xs={24} lg={8}>
                        <Card
                            title={
                                <div>
                                    <span className="flex items-center gap-2 text-base font-bold text-slate-900">
                                        <HomeOutlined className="text-orange-500" />
                                        Cây địa điểm
                                    </span>
                                    <span className="ml-6 text-xs font-normal text-slate-500">Chọn địa điểm để xem phòng ban</span>
                                </div>
                            }
                            extra={
                                <Space size="small">
                                    <Button
                                        size="small"
                                        icon={<UserAddOutlined />}
                                        disabled={loading || eligibleUnassignedUsers.length === 0 || assignmentTargets.length === 0}
                                        onClick={handlePrepareRandomAssignment}
                                    >
                                        Phân bổ Teacher/Student ({eligibleUnassignedUsers.length})
                                    </Button>
                                    <Button
                                        type="default"
                                        size="small"
                                        aria-label="Thêm địa điểm"
                                        title="Thêm địa điểm"
                                        icon={<PlusOutlined />}
                                        onClick={() => handleOpenLocationForm()}
                                    />
                                </Space>
                            }
                            className="!rounded-3xl !border-slate-200 shadow-sm"
                            styles={{ header: { borderBottom: '1px solid #f1f5f9', padding: '16px 18px' }, body: { padding: '12px 16px' } }}
                        >
                            {locationsLoadError ? (
                                <Empty description="Không tải được địa điểm" />
                            ) : locations.length === 0 && departments.length === 0 && !loadingLocations ? (
                                <Empty description="Chưa có địa điểm. Thêm mới hoặc import Excel để bắt đầu." />
                            ) : (
                                <div className="max-h-[560px] space-y-1 overflow-y-auto py-2" aria-busy={loadingLocations || loading}>
                                    {(loadingLocations || loading) && (
                                        <div className="py-2 text-center text-sm text-slate-500">Đang tải cơ cấu địa điểm...</div>
                                    )}
                                    {renderLocationOrgNode(ROOT_LOCATION)}
                                </div>
                            )}
                        </Card>
                    </Col>

                    <Col xs={24} lg={16}>
                        <Card
                            className="!rounded-3xl !border-slate-200 shadow-sm"
                            styles={{ body: { padding: 0 }, header: { borderBottom: '1px solid #f1f5f9' } }}
                            title={
                                <div className="flex min-h-10 flex-wrap items-center gap-2 py-1">
                                    <span className="flex items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
                                        <ApartmentOutlined className="text-blue-600" />
                                        Danh sách phòng ban
                                    </span>
                                    {selectedLocation && (
                                        <Tag color="orange" className="!m-0 !rounded-full !px-3">
                                            Địa điểm: {selectedLocation.name}
                                        </Tag>
                                    )}
                                    <span className="text-xs font-normal text-slate-400">
                                        {matchingDepartments.length} kết quả
                                    </span>
                                </div>
                            }
                            extra={
                                <Button
                                    type="default"
                                    size="small"
                                    aria-label="Thêm phòng ban"
                                    title="Thêm phòng ban"
                                    icon={<PlusOutlined />}
                                    disabled={activeChildLocations.length === 0}
                                    onClick={() => {
                                        setEditingDept(null);
                                        form.resetFields();
                                        form.setFieldsValue({
                                            locationId: activeChildLocations[0]?.id,
                                            status: 'ACTIVE',
                                        });
                                        setIsModalOpen(true);
                                    }}
                                />
                            }
                        >
                            <div className="border-b border-slate-100 bg-slate-50/60 p-4">
                                <Space wrap size={[8, 8]} className="w-full">
                                    <Input
                                        placeholder="Tìm mã hoặc tên..."
                                        prefix={<SearchOutlined />}
                                        className="!h-9 !w-full !rounded-lg sm:!w-[240px]"
                                        value={searchText}
                                        onChange={(e) => setSearchText(e.target.value)}
                                        allowClear
                                    />
                                    <Select
                                        aria-label="Lọc theo trạng thái"
                                        placeholder="Mọi trạng thái"
                                        allowClear
                                        className="!h-9 !w-full sm:!w-[160px]"
                                        value={statusFilter}
                                        onChange={setStatusFilter}
                                        options={[
                                            { value: 'ACTIVE', label: 'Đang hoạt động' },
                                            { value: 'INACTIVE', label: 'Ngừng hoạt động' },
                                        ]}
                                    />
                                    <Select
                                        aria-label="Lọc theo cấp phòng ban"
                                        placeholder="Mọi cấp"
                                        allowClear
                                        className="!h-9 !w-full sm:!w-[150px]"
                                        value={levelFilter}
                                        onChange={setLevelFilter}
                                        options={[
                                            { value: '1', label: 'Cấp 1' },
                                            { value: '2', label: 'Cấp 2' },
                                            { value: '3+', label: 'Cấp 3 trở lên' },
                                        ]}
                                    />
                                    <Button
                                        className="!h-9 !rounded-lg"
                                        disabled={!searchText && !statusFilter && !levelFilter && !missingAdminOnly && selectedLocationId === null}
                                        onClick={() => {
                                            setSearchText('');
                                            setStatusFilter(undefined);
                                            setLevelFilter(undefined);
                                            setMissingAdminOnly(false);
                                            setSelectedLocationId(null);
                                        }}
                                    >
                                        Đặt lại bộ lọc
                                    </Button>
                                    {selectedDepartmentKeys.length > 0 && (
                                        <Button
                                            icon={<RightOutlined />}
                                            className="!h-9 !rounded-lg"
                                            onClick={() => {
                                                setMoveTargetLocationId(undefined);
                                                setMovePreview(null);
                                                setIsMoveLocationModalOpen(true);
                                            }}
                                        >
                                            Chuyển {selectedDepartmentKeys.length} phòng ban
                                        </Button>
                                    )}
                                </Space>
                            </div>

                            <Table
                                columns={columns}
                                dataSource={departmentTree}
                                rowKey={(record) => String(record.id)}
                                loading={loading}
                                locale={{
                                    emptyText: (
                                        <Empty
                                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                                            description={departmentsLoadError
                                                ? 'Không tải được danh sách phòng ban. Vui lòng tải lại trang.'
                                                : departments.length === 0
                                                ? 'Chưa có phòng ban. Hãy thêm mới hoặc import từ Excel.'
                                                : 'Không tìm thấy phòng ban phù hợp với bộ lọc.'}
                                        />
                                    ),
                                }}
                                pagination={{ pageSize: 5 }}
                                className="[&_.ant-table-thead>tr>th]:!bg-slate-50 [&_.ant-table-thead>tr>th]:!text-xs [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-tbody>tr:hover>td]:!bg-orange-50/40"
                                rowSelection={{
                                    selectedRowKeys: selectedDepartmentKeys,
                                    onChange: (keys) => setSelectedDepartmentKeys(keys),
                                }}
                                expandedRowKeys={hasDepartmentFilters ? expandedDepartmentKeys : undefined}
                                onExpand={(expanded, record) => {
                                    const key = String(record.id);
                                    setExpandedDepartmentKeys((current) =>
                                        expanded
                                            ? Array.from(new Set([...current.map(String), key]))
                                            : current.filter((item) => String(item) !== key),
                                    );
                                }}
                                expandable={{
                                    expandIcon: ({ expanded, onExpand, record }) =>
                                        record.children?.length ? (
                                            <Button
                                                type="text"
                                                size="small"
                                                className="!h-7 !w-7 !rounded-md !border !border-orange-200 !bg-orange-50 !p-0 !text-orange-600 transition-colors hover:!border-orange-400 hover:!bg-orange-100 hover:!text-orange-700"
                                                aria-label={expanded ? 'Thu gọn phòng ban' : 'Mở rộng phòng ban'}
                                                icon={expanded ? <MinusOutlined /> : <PlusOutlined />}
                                                onClick={(event) => onExpand(record, event)}
                                            />
                                        ) : null,
                                }}
                            />
                        </Card>
                    </Col>
                </Row>

                <Modal
                    title={editingDept ? 'Chỉnh sửa phòng ban' : 'Thêm mới phòng ban'}
                    open={isModalOpen}
                    onCancel={() => setIsModalOpen(false)}
                    onOk={() => form.submit()}
                    okText="Lưu"
                    cancelText="Hủy"
                >
                    <Form
                        form={form}
                        layout="vertical"
                        onFinish={handleSubmitForm}
                        initialValues={{ status: 'ACTIVE' }}
                        preserve={false}
                    >
                        <Form.Item
                            name="code"
                            label="Mã phòng ban"
                            validateTrigger="onChange"
                            rules={[
                                { required: true, message: 'Vui lòng nhập mã phòng ban!' },
                                { max: 50, message: 'Mã phòng ban không được vượt quá 50 ký tự!' },
                            ]}
                        >
                            <Input
                                maxLength={51}
                                showCount={{ formatter: ({ count }) => `${count}/50` }}
                                placeholder="VD: IT-HN"
                            />
                        </Form.Item>

                        <Form.Item
                            name="name"
                            label="Tên phòng ban"
                            validateTrigger="onChange"
                            rules={[
                                { required: true, message: 'Vui lòng nhập tên phòng ban!' },
                                { max: 100, message: 'Tên phòng ban không được vượt quá 100 ký tự!' },
                            ]}
                        >
                            <Input
                                maxLength={101}
                                showCount={{ formatter: ({ count }) => `${count}/100` }}
                                placeholder="VD: Information Technology"
                            />
                        </Form.Item>

                        <Form.Item
                            name="locationId"
                            label="Địa điểm"
                            rules={[{ required: true, message: 'Vui lòng chọn chi nhánh!' }]}
                        >
                            <Select
                                placeholder="Chọn chi nhánh"
                                options={activeChildLocations.map((l) => ({
                                    value: l.id,
                                    label: l.name,
                                }))}
                                notFoundContent="Chưa có địa điểm con đang hoạt động"
                                onChange={(locationId) => {
                                    const parentId = Number(form.getFieldValue('parentDepartmentId'));
                                    const parent = departments.find((department) => Number(department.id) === parentId);
                                    if (parent && Number(parent.locationId) !== Number(locationId)) {
                                        form.setFieldValue('parentDepartmentId', undefined);
                                    }
                                }}
                            />
                        </Form.Item>

                        <Form.Item name="parentDepartmentId" label="Phòng ban cấp cha">
                            <Select
                                placeholder={selectedDepartmentFormLocationId == null
                                    ? 'Chọn địa điểm trước'
                                    : availableParentDepartments.length > 0
                                        ? 'Chọn phòng ban cha'
                                        : 'Không có phòng ban cha cùng địa điểm'}
                                allowClear
                                disabled={selectedDepartmentFormLocationId == null}
                                options={availableParentDepartments.map((d) => ({
                                        value: d.id,
                                        label: `${d.name} (${d.code})`,
                                    }))}
                            />
                        </Form.Item>

                        <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
                            <Select
                                options={[
                                    { value: 'ACTIVE', label: 'Đang hoạt động' },
                                    { value: 'INACTIVE', label: 'Ngừng hoạt động' },
                                ]}
                            />
                        </Form.Item>
                    </Form>
                </Modal>

                <Modal
                    title={editingLocation ? 'Chỉnh sửa địa điểm' : 'Thêm địa điểm'}
                    open={isLocationModalOpen}
                    onCancel={() => setIsLocationModalOpen(false)}
                    onOk={() => locationForm.submit()}
                    okText="Lưu"
                    cancelText="Hủy"
                >
                    <Form form={locationForm} layout="vertical" onFinish={handleSaveLocation} preserve={false}>
                        <Form.Item
                            name="code"
                            label="Mã địa điểm"
                            validateTrigger="onChange"
                            rules={[
                                { required: true, message: 'Vui lòng nhập mã địa điểm!' },
                                { max: 50, message: 'Mã địa điểm không được vượt quá 50 ký tự!' },
                            ]}
                        >
                            <Input
                                maxLength={51}
                                showCount={{ formatter: ({ count }) => `${count}/50` }}
                                placeholder="VD: HN"
                            />
                        </Form.Item>
                        <Form.Item
                            name="name"
                            label="Tên địa điểm"
                            validateTrigger="onChange"
                            rules={[
                                { required: true, message: 'Vui lòng nhập tên địa điểm!' },
                                { max: 100, message: 'Tên địa điểm không được vượt quá 100 ký tự!' },
                            ]}
                        >
                            <Input
                                maxLength={101}
                                showCount={{ formatter: ({ count }) => `${count}/100` }}
                                placeholder="VD: Hà Nội"
                            />
                        </Form.Item>
                        <Form.Item name="parentId" label="Địa điểm cha">
                            <TreeSelect
                                className="w-full"
                                placeholder="Chọn địa điểm cha"
                                treeData={locationParentTreeData}
                                treeDefaultExpandAll
                                treeLine
                                showSearch
                                treeNodeFilterProp="title"
                                filterTreeNode={(input, node) =>
                                    String(node.title ?? '').toLocaleLowerCase().includes(input.toLocaleLowerCase())
                                }
                                notFoundContent="Không tìm thấy địa điểm"
                            />
                        </Form.Item>
                        <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
                            <Select options={[
                                { value: 'ACTIVE', label: 'Đang hoạt động' },
                                { value: 'INACTIVE', label: 'Ngừng hoạt động' },
                            ]} />
                        </Form.Item>
                    </Form>
                </Modal>

                <Modal
                    title={`Lịch sử thay đổi - ${historyDepartment?.code ?? ''}`}
                    open={Boolean(historyDepartment)}
                    onCancel={() => setHistoryDepartment(null)}
                    footer={null}
                    width={900}
                >
                    <Table
                        rowKey="id"
                        dataSource={departmentHistory}
                        pagination={{ pageSize: 5 }}
                        columns={[
                            { title: 'Thời gian', dataIndex: 'createdAt', key: 'createdAt', render: (value: string) => new Date(value).toLocaleString() },
                            { title: 'Người thực hiện', dataIndex: 'actor', key: 'actor' },
                            { title: 'Thao tác', dataIndex: 'action', key: 'action' },
                            {
                                title: 'Trước thay đổi',
                                dataIndex: 'beforeValue',
                                key: 'beforeValue',
                                render: (value?: string) => renderDepartmentAuditSnapshot(value, Number(historyDepartment?.id)),
                            },
                            {
                                title: 'Sau thay đổi',
                                dataIndex: 'afterValue',
                                key: 'afterValue',
                                render: (value?: string) => renderDepartmentAuditSnapshot(value, Number(historyDepartment?.id)),
                            },
                        ]}
                    />
                </Modal>

                <Modal
                    title="Xem trước chuyển phòng ban"
                    open={isMoveLocationModalOpen}
                    onCancel={() => setIsMoveLocationModalOpen(false)}
                    width={800}
                    footer={[
                        <Button key="cancel" onClick={() => setIsMoveLocationModalOpen(false)}>
                            Hủy
                        </Button>,
                        <Button
                            key="preview"
                            loading={isLoadingMovePreview}
                            disabled={!moveTargetLocationId || selectedDepartmentKeys.length === 0}
                            onClick={() => void handlePreviewDepartmentMove()}
                        >
                            Xem trước ảnh hưởng
                        </Button>,
                        <Button
                            key="confirm"
                            type="primary"
                            loading={isMovingDepartments}
                            disabled={!movePreview}
                            onClick={() => void handleMoveDepartments()}
                        >
                            Xác nhận chuyển
                        </Button>,
                    ]}
                >
                    <p>Đã chọn {selectedDepartmentKeys.length} phòng ban. Hãy xem trước thông tin trước khi xác nhận.</p>
                    <Select
                        className="my-3 w-full"
                        placeholder="Chọn Location đích"
                        value={moveTargetLocationId}
                        onChange={(value) => {
                            setMoveTargetLocationId(value);
                            setMovePreview(null);
                        }}
                        options={locations
                            .filter((location) => location.status === 'ACTIVE' && location.parentId != null)
                            .map((location) => ({ value: location.id, label: `${location.name} (${location.code})` }))}
                    />
                    {movePreview && (
                        <>
                            <p>Location đích: <strong>{movePreview.targetLocationName}</strong></p>
                            <Table
                                size="small"
                                rowKey="id"
                                dataSource={movePreview.departments}
                                pagination={{ pageSize: 5 }}
                                columns={[
                                    { title: 'Mã', dataIndex: 'code', key: 'code' },
                                    { title: 'Phòng ban', dataIndex: 'name', key: 'name' },
                                    { title: 'Location hiện tại', dataIndex: 'sourceLocationName', key: 'sourceLocationName' },
                                    { title: 'Thành viên', dataIndex: 'memberCount', key: 'memberCount' },
                                    { title: 'Phòng ban con', dataIndex: 'childCount', key: 'childCount' },
                                ]}
                            />
                            <p className="mt-2 text-orange-700">
                                Chỉ các phòng ban được chọn sẽ chuyển; phòng ban con không nằm trong lựa chọn sẽ giữ nguyên Location.
                            </p>
                        </>
                    )}
                </Modal>

                <Modal
                    title="Import / Export Department"
                    open={isDataIoModalOpen}
                    onCancel={() => {
                        setIsDataIoModalOpen(false);
                        setImportFile(null);
                        setImportPreview(null);
                        setLocationImportFile(null);
                        setLocationImportPreview(null);
                    }}
                    width={850}
                    footer={[
                        <Button key="export" icon={<DownloadOutlined />} loading={isExporting} onClick={() => void handleExportDepartments()}>
                            Xuất Excel
                        </Button>,
                        <Button key="import" type="primary" icon={<UploadOutlined />} loading={isImporting}
                            disabled={!importFile || isPreviewingImport || !importPreview || importPreview.errors.length > 0}
                            onClick={() => void handleImportDepartments()}>
                            Import Excel
                        </Button>,
                    ]}
                >
                    <h3 className="mb-2 font-semibold">Import Department</h3>
                    <p className="mb-3">
                        Dùng cột <strong>Location Code</strong> để gán địa điểm; phòng ban cha phải có sẵn hoặc nằm ở dòng trước đó.
                    </p>
                    <Button className="mb-3" onClick={handleDownloadImportTemplate}>Tải mẫu Excel</Button>
                    <div className="flex items-center gap-3 rounded-md border border-gray-300 bg-white p-2">
                        <input ref={importFileInputRef} type="file" accept=".xlsx,.xls" className="hidden"
                            onChange={(event) => void handlePreviewImport(event.target.files?.[0])} />
                        <Button icon={<UploadOutlined />} onClick={() => importFileInputRef.current?.click()}>Chọn file</Button>
                        <span className="min-w-0 flex-1 truncate text-sm text-gray-500">{importFile?.name ?? 'Chưa chọn tệp'}</span>
                    </div>
                    {isPreviewingImport && <p className="mt-3">Đang kiểm tra dữ liệu trong file...</p>}
                    {importPreview && (
                        <div className="mt-3">
                            <p>
                                Tổng {importPreview.totalRows} dòng; hợp lệ {importPreview.validRows}; lỗi {importPreview.errors.length}.
                            </p>
                            {importPreview.errors.length > 0 && (
                                <>
                                    <Button className="mb-2" onClick={handleDownloadImportErrors}>Tải báo cáo lỗi</Button>
                                    <Table
                                        size="small"
                                        rowKey="rowNumber"
                                        dataSource={importPreview.errors}
                                        pagination={{ pageSize: 5 }}
                                        columns={[
                                            { title: 'Dòng', dataIndex: 'rowNumber', key: 'rowNumber' },
                                            { title: 'Lỗi', dataIndex: 'message', key: 'message' },
                                        ]}
                                    />
                                </>
                            )}
                        </div>
                    )}
                    <div className="my-5 border-t pt-4">
                        <h3 className="mb-2 font-semibold">Import Location</h3>
                        <p className="mb-3">
                            Địa điểm cha có thể đã tồn tại hoặc nằm ở dòng trước đó trong file. Hãy xem trước và sửa hết lỗi trước khi import.
                        </p>
                        <Button className="mb-3" onClick={handleDownloadLocationImportTemplate}>Tải mẫu Excel</Button>
                        <div className="flex items-center gap-3 rounded-md border border-gray-300 bg-white p-2">
                            <input
                                ref={locationImportFileInputRef}
                                type="file"
                                accept=".xlsx,.xls"
                                className="hidden"
                                onChange={(event) => void handlePreviewLocationImport(event.target.files?.[0])}
                            />
                            <Button icon={<UploadOutlined />} onClick={() => locationImportFileInputRef.current?.click()}>
                                Chọn file
                            </Button>
                            <span className="min-w-0 flex-1 truncate text-sm text-gray-500">
                                {locationImportFile?.name ?? 'Chưa chọn tệp'}
                            </span>
                            <Button
                                type="primary"
                                loading={isImportingLocations}
                                disabled={!locationImportFile || isPreviewingLocationImport || !locationImportPreview || locationImportPreview.errors.length > 0}
                                onClick={() => void handleImportLocations()}
                            >
                                Import Location
                            </Button>
                        </div>
                        {isPreviewingLocationImport && <p className="mt-3">Đang kiểm tra dữ liệu Location...</p>}
                        {locationImportPreview && (
                            <div className="mt-3">
                                <p>
                                    Tổng {locationImportPreview.totalRows} dòng; hợp lệ {locationImportPreview.validRows}; lỗi {locationImportPreview.errors.length}.
                                </p>
                                {locationImportPreview.errors.length > 0 && (
                                    <>
                                        <Button className="mb-2" onClick={handleDownloadLocationImportErrors}>
                                            Tải báo cáo lỗi Location
                                        </Button>
                                        <Table
                                            size="small"
                                            rowKey="rowNumber"
                                            dataSource={locationImportPreview.errors}
                                            pagination={{ pageSize: 5 }}
                                            columns={[
                                                { title: 'Dòng', dataIndex: 'rowNumber', key: 'rowNumber' },
                                                { title: 'Lỗi', dataIndex: 'message', key: 'message' },
                                            ]}
                                        />
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </Modal>

                <Modal
                    title="Xác nhận phân bổ ngẫu nhiên"
                    open={randomAssignmentPlan !== null}
                    onCancel={() => {
                        if (!isRandomAssigning) setRandomAssignmentPlan(null);
                    }}
                    onOk={() => void handleConfirmRandomAssignment()}
                    okText="Phân bổ"
                    cancelText="Hủy"
                    confirmLoading={isRandomAssigning}
                    closable={!isRandomAssigning}
                    maskClosable={!isRandomAssigning}
                >
                    {randomAssignmentPlan && (
                        <div>
                            <p className="mb-3 text-sm text-slate-600">
                                Sẽ phân bổ <strong>{eligibleTeacherCount} Teacher</strong> và <strong>{eligibleStudentCount} Student</strong>
                                {' '}chưa có phòng ban vào các phòng ban đang hoạt động. Mỗi nhóm được xáo trộn và chia tương đối đều;
                                Student sẽ nhỉnh hơn Teacher khi số lượng dữ liệu hiện có cho phép.
                                Admin, user đã có phòng ban và tài khoản có đồng thời role Teacher + Student sẽ được giữ nguyên/bỏ qua.
                            </p>
                            {eligibleTeacherCount < assignmentTargets.length && (
                                <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                                    Có {assignmentTargets.length} phòng ban nhưng chỉ có {eligibleTeacherCount} Teacher chưa được gán;
                                    một số phòng ban có thể chưa có Teacher sau khi phân bổ.
                                </p>
                            )}
                            {(skippedAdminCount > 0 || ambiguousRoleCount > 0) && (
                                <p className="mb-3 text-xs text-slate-500">
                                    Bỏ qua {skippedAdminCount} Admin và {ambiguousRoleCount} user có đồng thời role Teacher/Student.
                                </p>
                            )}
                            <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                                {assignmentTargets.map((department) => (
                                    <div
                                        key={department.id}
                                        className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 last:border-b-0"
                                    >
                                        <span className="truncate text-sm text-slate-700">
                                            {department.name} <span className="text-xs text-slate-400">({department.code})</span>
                                        </span>
                                        <Space size={4}>
                                            <Tag color="blue" className="!m-0 !rounded-full">
                                                {assignmentPreviewCounts.get(Number(department.id))?.teachers ?? 0} Teacher
                                            </Tag>
                                            <Tag color="green" className="!m-0 !rounded-full">
                                                {assignmentPreviewCounts.get(Number(department.id))?.students ?? 0} Student
                                            </Tag>
                                        </Space>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </Modal>

                <Modal
                    title="Thông tin chi tiết người dùng"
                    open={selectedTreeUser !== null}
                    onCancel={() => setSelectedTreeUser(null)}
                    footer={<Button onClick={() => setSelectedTreeUser(null)}>Đóng</Button>}
                    width={760}
                >
                    {selectedTreeUser && (
                        <Descriptions
                            bordered
                            size="small"
                            column={{ xs: 1, sm: 2 }}
                            className="mt-4"
                        >
                            <Descriptions.Item label="Họ và tên">
                                {[selectedTreeUser.lastName, selectedTreeUser.firstName].filter(Boolean).join(' ') || '--'}
                            </Descriptions.Item>
                            <Descriptions.Item label="ID">{selectedTreeUser.id ?? '--'}</Descriptions.Item>
                            <Descriptions.Item label="Username">{selectedTreeUser.username || '--'}</Descriptions.Item>
                            <Descriptions.Item label="Mã nhân viên">{selectedTreeUser.employeeCode || '--'}</Descriptions.Item>
                            <Descriptions.Item label="Email">{selectedTreeUser.email || '--'}</Descriptions.Item>
                            <Descriptions.Item label="Số điện thoại">{selectedTreeUser.phone || '--'}</Descriptions.Item>
                            <Descriptions.Item label="Trạng thái">
                                {selectedTreeUser.status === 'LOCKED'
                                    ? 'Bị khóa'
                                    : selectedTreeUser.status === 'INACTIVE' || selectedTreeUser.isActive === false
                                        ? 'Ngừng hoạt động'
                                        : 'Hoạt động'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Vai trò" span={2}>
                                {selectedTreeUser.roleIds?.map((roleId) =>
                                    roleById.get(Number(roleId)) ?? `Role ${roleId}`,
                                ).join(', ') || '--'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Phòng ban" span={2}>
                                {selectedTreeUser.departmentIds?.map((departmentId) =>
                                    departments.find((department) => Number(department.id) === Number(departmentId))?.name
                                    ?? `Department ${departmentId}`,
                                ).join(', ') || '--'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Đăng nhập gần nhất">
                                {selectedTreeUser.lastLoginAt
                                    ? new Date(selectedTreeUser.lastLoginAt).toLocaleString('vi-VN')
                                    : '--'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Ngày tạo">
                                {selectedTreeUser.createdAt
                                    ? new Date(selectedTreeUser.createdAt).toLocaleString('vi-VN')
                                    : '--'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Cập nhật lần cuối">
                                {selectedTreeUser.updatedAt
                                    ? new Date(selectedTreeUser.updatedAt).toLocaleString('vi-VN')
                                    : '--'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Mô tả" span={2}>
                                {selectedTreeUser.description || '--'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Mật khẩu" span={2}>
                                Không hiển thị vì lý do bảo mật.
                            </Descriptions.Item>
                        </Descriptions>
                    )}
                </Modal>

                <AssignUserModal
                    open={isUserModalOpen}
                    department={selectedDeptForUser}
                    onCancel={() => setIsUserModalOpen(false)}
                    onSuccess={() => void fetchDepartments()}
                />
            </div>
        </MainLayout>
    );
};

export default LocationDepartmentPage;
