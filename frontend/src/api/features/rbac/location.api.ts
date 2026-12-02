import { createBaseApiService } from "@/api/base-service.api";
import axiosInstance from "@/api/axios";
import type {
  LocationDTO as RbacLocationDTO,
  LocationFilter,
  LocationNode,
  LocationPayload,
  LocationAiStatus,
  LocationAiAnalysis,
  LocationStaffCandidate,
  LocationImportPreview as RbacLocationImportPreview,
} from "@/types/features/rbac/location";

const path = "/locations";

const base = createBaseApiService<RbacLocationDTO, LocationFilter>({ path });

export interface LocationDTO {
  id: number;
  code: string;
  name: string;
  parentId: number | null;
  status: "ACTIVE" | "INACTIVE";
}

export interface LocationImpact {
  childLocations: Array<{ id: number; code: string; name: string }>;
  departments: Array<{ id: number; code: string; name: string }>;
}

export interface LocationImportPreview {
  totalRows: number;
  validRows: number;
  errors: Array<{ rowNumber: number; message: string }>;
}

const toDepartmentPageLocation = (location: RbacLocationDTO): LocationDTO => ({
  id: Number(location.id),
  code: location.code ?? "",
  name: location.name ?? "",
  parentId: location.parentLocationId ?? null,
  status: location.status ?? (location.isActive === false ? "INACTIVE" : "ACTIVE"),
});

export const locationApi = Object.assign({}, base, {
  getTree: async (): Promise<LocationNode[]> => {
    const response = await axiosInstance.get(`${path}/tree`);
    return response.data;
  },
  createLocation: (data: LocationPayload): Promise<RbacLocationDTO> =>
    axiosInstance.post<RbacLocationDTO>(path, data).then((response) => response.data),
  updateLocation: (id: number, data: LocationPayload): Promise<RbacLocationDTO> =>
    axiosInstance.put<RbacLocationDTO>(`${path}/${id}`, data).then((response) => response.data),
  getAssignableUsers: (locationId: number, search = ""): Promise<LocationStaffCandidate[]> =>
    axiosInstance.get<LocationStaffCandidate[]>(`${path}/${locationId}/assignable-users`, {
      params: { search },
    }).then((response) => response.data),
  assignUsers: (locationId: number, userIds: number[]): Promise<void> =>
    axiosInstance.post(`${path}/${locationId}/users`, {
      userIds,
    }).then(() => undefined),
  unassignUser: (locationId: number, userId: number): Promise<void> =>
    axiosInstance.delete(`${path}/${locationId}/users/${userId}`).then(() => undefined),
  getAiStatus: (): Promise<LocationAiStatus> =>
    axiosInstance.get<LocationAiStatus>(`${path}/ai/status`).then((response) => response.data),
  analyzeWithAi: (): Promise<LocationAiAnalysis> =>
    axiosInstance.post<LocationAiAnalysis>(`${path}/ai/analyze`, null, {
      timeout: 210000,
    }).then((response) => response.data),
  previewImport: (file: File): Promise<RbacLocationImportPreview> => {
    const formData = new FormData();
    formData.append("file", file);
    return axiosInstance.post<RbacLocationImportPreview>(`${path}/import/preview`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000,
    }).then((response) => response.data);
  },
  getAllForDepartmentPage: async (): Promise<LocationDTO[]> => {
    const firstPage = await base.getPage({ page: 0, size: 500 });
    const remainingPages = await Promise.all(
      Array.from({ length: Math.max(0, firstPage.totalPages - 1) }, (_, index) =>
        base.getPage({ page: index + 1, size: 500 }),
      ),
    );
    return [...firstPage.content, ...remainingPages.flatMap((page) => page.content)]
      .map(toDepartmentPageLocation);
  },
  createForDepartmentPage: async (location: Omit<LocationDTO, "id">): Promise<LocationDTO> => {
    const { parentId, ...details } = location;
    return toDepartmentPageLocation(await locationApi.createLocation({
      ...details,
      parentLocationId: parentId,
    }));
  },
  updateForDepartmentPage: async (id: number, location: Omit<LocationDTO, "id">): Promise<LocationDTO> => {
    const { parentId, ...details } = location;
    return toDepartmentPageLocation(await locationApi.updateLocation(id, {
      ...details,
      parentLocationId: parentId,
    }));
  },
  deleteForDepartmentPage: (id: number): Promise<void> => base.delete(String(id)),
  getImpactForDepartmentPage: async (id: number): Promise<LocationImpact> =>
    (await axiosInstance.get<LocationImpact>(`${path}/${id}/impact`)).data,
  previewImportForDepartmentPage: async (file: File): Promise<LocationImportPreview> => {
    const preview = await locationApi.previewImport(file);
    return {
      totalRows: preview.totalRows,
      validRows: preview.validRows,
      errors: preview.rows.filter((row) => !row.valid)
        .map((row) => ({ rowNumber: row.rowNumber, message: row.message })),
    };
  },
  importForDepartmentPage: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return (await axiosInstance.post(`${path}/location-department/import`, formData)).data;
  },
});
