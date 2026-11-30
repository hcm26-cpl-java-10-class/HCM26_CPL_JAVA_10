export interface TechnicalGroupItem {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  displayOrder: number;
  isActive: boolean;
  topicCount?: number;
  programCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TechnicalGroupPageParams {
  page?: number;
  size?: number;
  search?: string;
  isActive?: boolean;
  sort?: string;
}
