import type { EntitySchema } from "@/types";

export const categorySchema: EntitySchema = {
  entityName: "project-template-category",
  idField: "name",
  fields: [
    { name: "name", label: "Category name", type: "text", sortable: true, hideable: false, minWidth: 240 },
    { name: "templateCount", label: "Templates using category", type: "number", sortable: true, width: 210 },
  ],
};
