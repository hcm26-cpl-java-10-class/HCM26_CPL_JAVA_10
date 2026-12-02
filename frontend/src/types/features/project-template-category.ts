export interface TemplateCategory {
  name: string;
  source: "TENANT" | "SHARED" | "IN_USE";
  templateCount: number;
  canEdit: boolean;
  canDelete: boolean;
}

export interface TemplateCategoryPayload {
  name: string;
}
