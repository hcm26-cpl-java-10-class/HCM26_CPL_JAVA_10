import axiosInstance from "@/api/axios";
import type { PageResponse, Pagination } from "@/types/common/pageable";
import type { TemplateCategory, TemplateCategoryPayload } from "@/types/features/project-template-category";

const path = "/project-template-categories";

export const templateCategoryApi = {
  async getPage(pagination: Pagination, search?: string, filter?: { source?: string }) {
    const params = new URLSearchParams({ page: String(pagination.page ?? 0), size: String(pagination.size ?? 10) });
    const sort = pagination.sort ?? "name,asc";
    (Array.isArray(sort) ? sort : [sort]).forEach(value => params.append("sort", value));
    if (search?.trim()) params.set("search", search.trim());
    if (filter?.source) params.set("source", filter.source);
    return (await axiosInstance.get<PageResponse<TemplateCategory>>(path, { params })).data;
  },
  async create(payload: TemplateCategoryPayload) {
    return (await axiosInstance.post<TemplateCategory>(path, payload)).data;
  },
  async update(name: string, payload: TemplateCategoryPayload) {
    return (await axiosInstance.put<TemplateCategory>(path, payload, { params: { name } })).data;
  },
  async delete(name: string) {
    await axiosInstance.delete(path, { params: { name } });
  },
};
