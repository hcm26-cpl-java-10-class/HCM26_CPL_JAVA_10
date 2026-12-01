import axiosInstance from "../axios";
import type { PageResponse } from "@/types/common/pageable";
import type {
  TechnicalGroupItem,
  TechnicalGroupPageParams,
} from "@/types/features/technical-group";

const path = "/technical-groups";

export const technicalGroupApi = {
  getPage: async (params: TechnicalGroupPageParams): Promise<PageResponse<TechnicalGroupItem>> => {
    const res = await axiosInstance.get<PageResponse<TechnicalGroupItem>>(path, { params });
    return res.data;
  },

  getActive: async (): Promise<TechnicalGroupItem[]> => {
    const res = await axiosInstance.get<TechnicalGroupItem[]>(`${path}/active`);
    return res.data;
  },

  getById: async (id: number | string): Promise<TechnicalGroupItem> => {
    const res = await axiosInstance.get<TechnicalGroupItem>(`${path}/${id}`);
    return res.data;
  },

  create: async (data: Partial<TechnicalGroupItem>): Promise<TechnicalGroupItem> => {
    const res = await axiosInstance.post<TechnicalGroupItem>(path, data);
    return res.data;
  },

  update: async (
    id: number | string,
    data: Partial<TechnicalGroupItem>
  ): Promise<TechnicalGroupItem> => {
    const res = await axiosInstance.put<TechnicalGroupItem>(`${path}/${id}`, data);
    return res.data;
  },

  changeStatus: async (id: number | string, active: boolean): Promise<TechnicalGroupItem> => {
    const res = await axiosInstance.patch<TechnicalGroupItem>(`${path}/${id}/status`, null, {
      params: { active },
    });
    return res.data;
  },

  isReferenced: async (id: number | string): Promise<boolean> => {
    const res = await axiosInstance.get<boolean>(`${path}/${id}/is-referenced`);
    return res.data;
  },

  delete: async (id: number | string): Promise<void> => {
    await axiosInstance.delete(`${path}/${id}`);
  },
};
