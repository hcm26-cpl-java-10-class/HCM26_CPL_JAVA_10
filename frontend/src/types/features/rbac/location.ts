export interface LocationUser {
  id: number;
  email?: string;
  fullName: string;
  phone?: string;
  roleName?: string;
}

export interface LocationNode {
  id: number;
  code: string;
  name: string;
  parentId: number | null;
  parentLocationId?: number | null;
  status?: string;
  isActive?: boolean;
  path?: string;
  level?: number;
  totalUsers?: number;
  users?: LocationUser[];
  children?: LocationNode[];
}

export interface LocationTreeProps {
  onSelectLocation?: (node: LocationNode) => void;
  selectedLocationId?: number | null;
}

export interface LocationDTO {
  id: number;
  code: string;
  name: string;
  parentLocationId?: number | null;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LocationFilter {
  code?: string;
  name?: string;
  search?: string;
  page?: number;
  size?: number;
}

export interface LocationPayload {
  code: string;
  name: string;
  description?: string;
  status?: "ACTIVE" | "INACTIVE";
  parentLocationId?: number | null;
}

export type LocationAiSeverity = "HIGH" | "MEDIUM" | "LOW";

export interface LocationAiFinding {
  severity: LocationAiSeverity;
  title: string;
  description: string;
  locationId?: number | null;
  locationCode?: string | null;
  suggestedAction: string;
}

export interface LocationAiStatus {
  configured: boolean;
}

export interface LocationAiAnalysis {
  configured: boolean;
  aiUsed: boolean;
  summary: string;
  warning?: string | null;
  findings: LocationAiFinding[];
}

export interface LocationStaffCandidate {
  id: number;
  email: string;
  fullName: string;
  employeeCode?: string | null;
  roleName?: string | null;
}

export interface LocationImportPreviewRow {
  rowNumber: number;
  code: string;
  name: string;
  parentCode: string;
  status: "ACTIVE" | "INACTIVE";
  message: string;
  valid: boolean;
}

export interface LocationImportPreview {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  rows: LocationImportPreviewRow[];
}