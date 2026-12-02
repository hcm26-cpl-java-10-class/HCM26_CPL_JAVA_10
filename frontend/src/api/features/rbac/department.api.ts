import { createBaseApiService } from "@/api/base-service.api";
import type { DepartmentDTO, DepartmentFilter } from "@/types";
import type { ImportResult } from "@/types/common/import-result";
import axiosInstance from "@/api/axios";

export interface DepartmentImportPreview {
  totalRows: number;
  validRows: number;
  errors: Array<{ rowNumber: number; message: string }>;
}

export interface DepartmentImpact {
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  descendants: Array<{ id: number; code: string; name: string; status: string }>;
  members: Array<{ id: number; name: string; email: string }>;
}

export interface DepartmentAuditEntry {
  id: number;
  departmentId: number;
  departmentCode: string;
  action: string;
  actor: string;
  beforeValue?: string;
  afterValue?: string;
  createdAt: string;
}

export interface DepartmentLocationMoveRequest {
  departmentIds: number[];
  targetLocationId: number;
}

export interface DepartmentLocationMovePreview {
  targetLocationName: string;
  departments: Array<{
    id: number;
    code: string;
    name: string;
    sourceLocationName: string;
    memberCount: number;
    childCount: number;
  }>;
}

// TODO: TV5 (T15) hoàn thiện BE Department; file này chỉ dùng để form User lấy danh sách chọn.
const path = "/departments";

const base = createBaseApiService<DepartmentDTO, DepartmentFilter>({ path });

export const departmentApi = Object.assign({}, base, {
  previewImport: async (file: File): Promise<DepartmentImportPreview> => {
    const formData = new FormData();
    formData.append("file", file);
    return (await axiosInstance.post(`${path}/import/preview`, formData)).data;
  },
  importLocationDepartment: async (file: File): Promise<ImportResult> => {
    const formData = new FormData();
    formData.append("file", file);
    return (await axiosInstance.post(`${path}/location-department/import`, formData)).data;
  },
  getImpact: async (id: number): Promise<DepartmentImpact> =>
    (await axiosInstance.get(`${path}/${id}/impact`)).data,
  getHistory: async (id: number): Promise<DepartmentAuditEntry[]> =>
    (await axiosInstance.get(`${path}/${id}/history`)).data,
  previewLocationMove: async (request: DepartmentLocationMoveRequest): Promise<DepartmentLocationMovePreview> =>
    (await axiosInstance.post(`${path}/location-move/preview`, request)).data,
  moveLocation: async (request: DepartmentLocationMoveRequest): Promise<number> =>
    (await axiosInstance.post(`${path}/location-move`, request)).data,
});
