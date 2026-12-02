import { useState } from "react";
import { Download } from "lucide-react";
import api from "@/api/axios";
import ActionButton from "@/components/datatable/common/ActionButton";
import { ExportModal } from "@/components/datatable/dataio/ExportModal";
import { downloadBlob, getFilenameFromHeader } from "@/components/datatable/util/dataio.utils";
import type { FileFormat } from "@/types";

export function SyllabusExportAction({ search, status }: { search: string; status: string }) {
    const [open, setOpen] = useState(false);
    async function exportFile(format: FileFormat) {
        const response = await api.get("/syllabuses/export", {
            params: { format, search, ...(status === "all" ? {} : { status }) },
            responseType: "blob",
        });
        const extension = format === "EXCEL" ? "xlsx" : format.toLowerCase();
        downloadBlob(response.data as Blob, getFilenameFromHeader(response.headers["content-disposition"]) || `syllabuses.${extension}`);
    }
    return <>
        <ActionButton title="Export" tooltip="Export filtered syllabuses" variant="secondary" icon={<Download size={16} />} onClick={() => setOpen(true)} />
        <ExportModal open={open} onOpenChange={setOpen} table={{ schema: { entityName: "syllabus" }, exportFile }}
            title="Export Syllabuses" description="Export all matching records. Excel includes four academic sheets; CSV and PDF contain a summary." />
    </>;
}
