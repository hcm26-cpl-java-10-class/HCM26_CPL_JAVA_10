import axiosInstance from "@/api/axios";
import { createBaseApiService } from "@/api/base-service.api";
import type {
  CertificateDTO,
  CertificateFilter,
  CertificateVerificationDTO,
  StudentCertificateProgressItem,
  SyncEligibleResponse,
} from "@/types";

const path = "/certificates";

const base = createBaseApiService<CertificateDTO, CertificateFilter>({
  path: path,
});

export const certificateApi = Object.assign({}, base, {
  getMyCertificates: async (): Promise<CertificateDTO[]> => {
    const response = await axiosInstance.get<CertificateDTO[]>(
      `${path}/my-certificates`
    );
    return response.data;
  },

  getMyProgress: async (): Promise<StudentCertificateProgressItem[]> => {
    const response = await axiosInstance.get<StudentCertificateProgressItem[]>(
      `${path}/my-progress`
    );
    return response.data;
  },

  getByEnrollment: async (enrollmentId: number): Promise<CertificateDTO> => {
    const response = await axiosInstance.get<CertificateDTO>(
      `${path}/enrollment/${enrollmentId}`
    );
    return response.data;
  },

  verify: async (
    verificationToken: string
  ): Promise<CertificateVerificationDTO> => {
    const response = await axiosInstance.get<CertificateVerificationDTO>(
      `${path}/verify/${encodeURIComponent(verificationToken)}`
    );
    return response.data;
  },

  revoke: async (id: number, reason: string): Promise<CertificateDTO> => {
    const response = await axiosInstance.post<CertificateDTO>(
      `${path}/${id}/revoke`,
      { reason }
    );
    return response.data;
  },

  reinstate: async (id: number): Promise<CertificateDTO> => {
    const response = await axiosInstance.post<CertificateDTO>(
      `${path}/${id}/reinstate`
    );
    return response.data;
  },

  syncEligible: async (courseId?: number): Promise<SyncEligibleResponse> => {
    const response = await axiosInstance.post<SyncEligibleResponse>(
      `${path}/sync-eligible`,
      null,
      { params: courseId !== undefined ? { courseId } : undefined }
    );
    return response.data;
  },

  getQrUrl: (verificationToken: string): string => {
    const baseURL = (axiosInstance.defaults.baseURL || "/api").replace(/\/+$/, "");
    const originParam =
      typeof window !== "undefined" && window.location?.origin
        ? `?origin=${encodeURIComponent(window.location.origin)}`
        : "";
    return `${baseURL}${path}/qr/${encodeURIComponent(verificationToken)}${originParam}`;
  },
});
