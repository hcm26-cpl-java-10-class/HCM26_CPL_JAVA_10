import type { BaseDTO, BaseFilter } from "@/types/common/base";

export interface DepartmentDTO extends BaseDTO {
  code?: string;
  name?: string;
  parentDepartmentId?: string | number | null;
  locationId?: string | number | null;
  parentDepartmentName?: string | null;
  locationName?: string | null;
  children?: DepartmentDTO[];
  userCount?: number;
  status?: string;
}

export interface DepartmentFilter extends BaseFilter {
  parentDepartmentId?: string | number;
}
