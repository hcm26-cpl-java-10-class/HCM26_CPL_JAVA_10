import axiosInstance from "@/api/axios";

export type StudentTransferStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface StudentTransferDTO {
  id: number;
  studentId: number;
  studentCode?: string;
  studentName: string;
  studentEmail: string;
  oldDepartmentName?: string;
  newDepartmentId?: number;
  newDepartmentName?: string;
  oldClassName?: string;
  newClassId?: number;
  newClassName?: string;
  reason?: string;
  status: StudentTransferStatus;
  requestedByName?: string;
  approvedByName?: string;
  effectiveDate?: string;
  requestDate: string;
  decidedAt?: string;
  decisionReason?: string;
}

export interface StudentTransferHistoryDTO {
  id: number;
  transferId: number;
  studentId: number;
  studentName: string;
  action: "CREATED" | "VALIDATION_PASSED" | "VALIDATION_FAILED" | "APPROVE" | "REJECT" | "CANCEL";
  previousStatus?: string;
  newStatus?: string;
  actionBy?: number;
  actionByName?: string;
  actionDate: string;
  comment?: string;
}

export interface StudentTransferValidationDTO {
  transferId: number;
  passed: boolean;
  checks: Array<{ key: string; label: string; passed: boolean; message: string }>;
}

export interface TransferPage<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export const studentTransferApi = {
  search: async (params: {
    status?: StudentTransferStatus;
    search?: string;
    page?: number;
    size?: number;
  }): Promise<TransferPage<StudentTransferDTO>> => {
    const response = await axiosInstance.get<TransferPage<StudentTransferDTO>>("/student-transfers", { params });
    return response.data;
  },
  create: async (payload: {
    studentId: number;
    newDepartmentId?: number;
    newClassId?: number;
    detailedExplanation: string;
    effectiveDate?: string;
  }): Promise<StudentTransferDTO> => {
    const response = await axiosInstance.post<StudentTransferDTO>("/student-transfers", payload);
    return response.data;
  },
  bulkCreate: async (payload: {
    studentIds: number[];
    newDepartmentId?: number;
    newClassId?: number;
    detailedExplanation: string;
    effectiveDate?: string;
  }): Promise<StudentTransferDTO[]> => {
    const response = await axiosInstance.post<StudentTransferDTO[]>("/student-transfers/bulk", payload);
    return response.data;
  },
  approve: async (id: number, reason?: string): Promise<StudentTransferDTO> => {
    const response = await axiosInstance.post<StudentTransferDTO>(`/student-transfers/${id}/approve`, { reason });
    return response.data;
  },
  reject: async (id: number, reason?: string): Promise<StudentTransferDTO> => {
    const response = await axiosInstance.post<StudentTransferDTO>(`/student-transfers/${id}/reject`, { reason });
    return response.data;
  },
  cancel: async (id: number, reason?: string): Promise<StudentTransferDTO> => {
    const response = await axiosInstance.post<StudentTransferDTO>(`/student-transfers/${id}/cancel`, { reason });
    return response.data;
  },
  validate: async (id: number): Promise<StudentTransferValidationDTO> => {
    const response = await axiosInstance.post<StudentTransferValidationDTO>(`/student-transfers/${id}/validate`);
    return response.data;
  },
  history: async (id: number): Promise<StudentTransferHistoryDTO[]> => {
    const response = await axiosInstance.get<StudentTransferHistoryDTO[]>(`/student-transfers/${id}/history`);
    return response.data;
  },
};
