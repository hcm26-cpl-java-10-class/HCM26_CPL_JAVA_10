import { mockInterviewApi, type RecordedInterviewInvitation } from "@/api/features/mock-interviews.api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Video } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

function dateLabel(value: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

export default function RecordedInterviewManagementPage() {
  const [video, setVideo] = useState<{ id: number; url: string } | null>(null);
  const invitationsQuery = useQuery({ queryKey: ["mock-interviews", "recorded"], queryFn: mockInterviewApi.getRecordedInterviewInvitations });
  const rows: RecordedInterviewInvitation[] = invitationsQuery.data ?? [];

  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);

  async function openVideo(id: number) {
    try {
      if (video) URL.revokeObjectURL(video.url);
      const blob = await mockInterviewApi.getRecordedInterviewVideo(id);
      setVideo({ id, url: URL.createObjectURL(blob) });
    } catch {
      toast.error("The recording could not be loaded. It may have expired.");
    }
  }

  return (
    <MainLayout pathName={{ interviews: "Mock Interviews", recordings: "Recorded interviews" }}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
        <Button variant="ghost" asChild><Link to="/interviews"><ArrowLeft className="mr-2 size-4" />Mock interviews</Link></Button>
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">Recorded interviews</h1>
          <p className="mt-1 text-sm text-muted-foreground">Send individual links and review submitted recordings. Videos are deleted 30 days after submission.</p>
        </header>

        <Card className="rounded-2xl">
          <CardHeader><CardTitle>Submitted video recordings</CardTitle><CardDescription>This library is for reviewing submissions. Send interviews from the Mock Interviews workspace. Videos are deleted 30 days after submission.</CardDescription></CardHeader>
          <CardContent>
            {invitationsQuery.isPending ? <p role="status" className="py-8 text-center text-sm text-muted-foreground">Loading invitations…</p> : invitationsQuery.isError ? <div role="alert" className="space-y-3"><p>Could not load recorded interviews.</p><Button variant="outline" onClick={() => void invitationsQuery.refetch()}>Retry</Button></div> : rows.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No recorded interview invitations yet.</p> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-3 font-medium">Recipient</th><th className="p-3 font-medium">Format</th><th className="p-3 font-medium">Status</th><th className="p-3 font-medium">Submitted</th><th className="p-3 font-medium">Video expires</th><th className="p-3 font-medium">Video</th></tr></thead><tbody>
                {rows.map((row) => <tr key={row.id} className="border-b last:border-0"><td className="p-3"><p className="font-medium">{row.recipientName}</p><p className="text-xs text-muted-foreground">{row.recipientEmail}</p></td><td className="p-3">{row.interviewTypeName}</td><td className="p-3"><Badge variant="outline" className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200">{row.status}</Badge></td><td className="p-3">{dateLabel(row.submittedAt)}</td><td className="p-3">{dateLabel(row.videoExpiresAt)}</td><td className="p-3">{row.videoAvailable ? <Button size="sm" variant="outline" onClick={() => void openVideo(row.id)}><Video className="mr-2 size-4" />Watch</Button> : <span className="text-muted-foreground">—</span>}</td></tr>)}
              </tbody></table></div>
            )}
          </CardContent>
        </Card>
        {video && <Card className="rounded-2xl"><CardHeader><CardTitle className="flex items-center gap-2">Recording #{video.id}<a className="ml-auto text-sm font-normal underline" href={video.url} target="_blank" rel="noreferrer">Open in new tab <ExternalLink className="inline size-3" /></a></CardTitle></CardHeader><CardContent><video className="max-h-[70vh] w-full rounded-xl bg-black" controls src={video.url} /></CardContent></Card>}
      </main>
    </MainLayout>
  );
}
