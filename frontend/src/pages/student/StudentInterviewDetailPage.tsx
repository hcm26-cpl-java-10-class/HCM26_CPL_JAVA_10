import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MockInterviewLanguageProvider } from "@/pages/management/project/interviews/MockInterviewLanguage";
import { InterviewActionPlanPanel } from "@/pages/management/project/interviews/MockInterviewInsights";
import { describeApiError } from "@/utils/api-error.utils";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarClock, ClipboardCheck, LockKeyhole, Video } from "lucide-react";
import { Link, useParams } from "react-router-dom";

function displayTime(value: string, timeZone: string) {
  return `${value.replace("T", " ")} (${timeZone})`;
}

export default function StudentInterviewDetailPage() {
  const { interviewId } = useParams();
  const id = Number(interviewId);
  const query = useQuery({
    queryKey: ["mock-interviews", "mine", id],
    queryFn: () => mockInterviewApi.getMySession(id),
    enabled: Number.isInteger(id) && id > 0,
    retry: false,
  });

  return (
    <MockInterviewLanguageProvider>
      <MainLayout pathName={{ interviews: "Mock Interviews", [interviewId ?? "detail"]: "Interview details" }}>
        <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
        <Button variant="ghost" className="-ml-3 rounded-lg" asChild><Link to="/mock-interviews"><ArrowLeft className="mr-2 size-4" />My interviews</Link></Button>
        {query.isPending ? (
          <Card className="rounded-2xl"><CardContent className="py-16 text-center text-sm text-muted-foreground" role="status">Loading interview details…</CardContent></Card>
        ) : query.isError || !query.data ? (
          <Card className="rounded-2xl"><CardContent className="space-y-3 p-6" role="alert">
            <p>Interview details could not be loaded: {describeApiError(query.error).message}</p>
            <Button variant="outline" className="rounded-lg" onClick={() => void query.refetch()}>Retry</Button>
          </CardContent></Card>
        ) : (
          <>
            <header className="relative isolate overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-800 via-slate-950 to-black px-6 py-7 text-white shadow-lg sm:px-8 sm:py-9">
              <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-24 z-0 size-64 rounded-full border border-white/10" />
              <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
                <div className="space-y-3">
                  <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-200">INTERVIEW PRACTICE</Badge>
                  <div>
                    <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{query.data.interviewTypeName}</h1>
                    <p className="mt-2 text-sm text-slate-300">Review the session details and your published feedback.</p>
                  </div>
                </div>
                <Badge variant="outline" className="rounded-full border-slate-600 bg-slate-900/60 px-3 py-1 text-slate-100">{query.data.status}</Badge>
              </div>
            </header>
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle>Session details</CardTitle>
                <CardDescription>Your schedule and interviewer information.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="flex gap-3 rounded-xl border bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                  <CalendarClock className="mt-0.5 size-5 shrink-0 text-slate-600 dark:text-slate-300" />
                  <div><p className="text-sm text-muted-foreground">Date and time</p><p className="mt-1 font-medium">{displayTime(query.data.startsAt, query.data.timeZone)}</p></div>
                </div>
                <div className="flex gap-3 rounded-xl border bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                  <ClipboardCheck className="mt-0.5 size-5 shrink-0 text-slate-600 dark:text-slate-300" />
                  <div><p className="text-sm text-muted-foreground">Interviewer</p><p className="mt-1 font-medium">{query.data.interviewerName}</p></div>
                </div>
                {query.data.meetingUrl && <div className="sm:col-span-2"><Button variant="outline" className="rounded-xl" asChild><a href={query.data.meetingUrl} target="_blank" rel="noreferrer"><Video className="mr-2 size-4" />Open meeting room</a></Button></div>}
              </CardContent>
            </Card>
            {query.data.feedbackPublished ? (
              <Card className="rounded-2xl">
                <CardHeader>
                  <CardTitle>Published feedback</CardTitle>
                  <CardDescription>Feedback shared by your interviewer after reviewing the session.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  {query.data.recommendation && <div className="rounded-xl border p-4"><p className="text-sm text-muted-foreground">Recommendation</p><p className="mt-1 font-medium">{query.data.recommendation}</p></div>}
                  {query.data.overallFeedback && <div className="rounded-xl border p-4"><p className="text-sm text-muted-foreground">Overall feedback</p><p className="mt-2 whitespace-pre-wrap leading-6">{query.data.overallFeedback}</p></div>}
                  <div className="space-y-3">
                    {query.data.scores.map((score) => (
                      <article key={score.competencyName} className="rounded-xl border p-4 transition-shadow hover:shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="font-medium">{score.competencyName}</h2>
                          <Badge variant="outline" className="rounded-full border-slate-300 tabular-nums dark:border-slate-700">{score.score ?? "—"} / {score.maxScore}</Badge>
                        </div>
                        {score.feedback && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{score.feedback}</p>}
                      </article>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="rounded-2xl border-dashed shadow-none"><CardContent className="flex gap-4 p-6 sm:p-7">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"><LockKeyhole className="size-5" /></span>
                <div>
                  <h2 className="font-semibold">Feedback has not been published</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">Your interviewer’s private notes are not visible. Published feedback will appear here when it is ready.</p>
                </div>
              </CardContent></Card>
            )}
            {query.data.feedbackPublished && <InterviewActionPlanPanel interviewId={id} studentView />}
          </>
        )}
        </div>
      </MainLayout>
    </MockInterviewLanguageProvider>
  );
}
