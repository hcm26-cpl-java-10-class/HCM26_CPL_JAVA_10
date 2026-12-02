import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link2, Loader2, Search } from "lucide-react";

import { syllabusExtrasApi, type SyllabusCourseUsage, type MappingPair, type MappingPreview } from "@/api/features/demo/syllabus-extras.api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDebouncedValue } from "@/pages/management/demo/course/hooks/useDebouncedValue";

type Props = {
  syllabus: SyllabusCourseUsage | null;
  onClose: () => void;
};

/** Link or review existing Course mappings without changing its content. */
export function CourseUsageLinkDialog({ syllabus, onClose }: Props) {
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState("all");
  const [review, setReview] = useState(false);
  const debounced = useDebouncedValue(search.trim(), 300);
  const queryClient = useQueryClient();
  const coursesQuery = useQuery({
    queryKey: ["syllabus-link-candidates", debounced],
    queryFn: () => syllabusExtrasApi.availableCourses(debounced),
    enabled: syllabus !== null && syllabus.syllabusStatus === "PUBLISHED" && syllabus.syllabusActive,
    retry: false,
  });
  const linkMutation = useMutation({
    mutationFn: ({ courseId, mappings }: { courseId: number; mappings: MappingPair[] }) => syllabusExtrasApi.saveMapping(syllabus!.syllabusId, courseId, mappings),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["syllabus-course-usage"] });
      await queryClient.invalidateQueries({ queryKey: ["syllabus-link-candidates"] });
      await queryClient.invalidateQueries({ queryKey: ["syllabus-course-mapping"] });
      await queryClient.invalidateQueries({ queryKey: ["student-syllabus-related-courses"] });
      toast.success("Course link and mapping saved.");
      setReview(false);
      setFilter("all");
      await queryClient.invalidateQueries({ queryKey: ["course-detail"] });
      setSearch("");
      setSelectedId(null);
      onClose();
    },
    onError: () => toast.error("Could not save the Course link or mapping. Check permissions and selected content."),
  });

  function close() {
    if (linkMutation.isPending) return;
    setSearch("");
    setSelectedId(null);
    setReview(false);
    setFilter("all");
    onClose();
  }

  const eligible = syllabus?.syllabusStatus === "PUBLISHED" && syllabus.syllabusActive;
  const candidates = (coursesQuery.data ?? []).filter(c => filter === "all" || (filter === "linked" ? (c.syllabusIds?.length ?? 0) > 0 : !c.syllabusIds?.length));
  const selected = candidates.find(c => c.id === selectedId);
  const existing = syllabus?.courses.some(c => c.id === selectedId) ?? false;

  return (
    <Dialog open={syllabus !== null} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="w-[min(96vw,820px)] max-w-none max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-[820px]">
        <DialogHeader className="border-b px-5 pb-4 pt-5 pr-12">
          <DialogTitle className="flex items-center gap-2"><Link2 className="size-4" /> {review ? "Review Topic Mapping" : "Link Existing Course"}</DialogTitle>
          <DialogDescription>
            {syllabus?.syllabusCode} · {syllabus?.syllabusName}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 p-5">
          {!eligible ? (
            <p role="alert" className="text-sm text-muted-foreground">Publish and activate this Syllabus before linking a Course.</p>
          ) : review && syllabus && selectedId !== null ? (
            <MappingStep key={`${syllabus.syllabusId}-${selectedId}`} syllabusId={syllabus.syllabusId} courseId={selectedId} existing={existing} pending={linkMutation.isPending} onBack={() => setReview(false)} onSave={mappings => linkMutation.mutate({ courseId: selectedId, mappings })} />
          ) : (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input aria-label="Search Courses" value={search} onChange={(e) => { setSearch(e.target.value); setSelectedId(null); }}
                  placeholder="Search by Course name..." className="pl-9" />
              </div>
              <p className="text-xs text-muted-foreground">Courses may be shared across Syllabuses. Select an existing link to edit its mapping.</p>
              <div className="flex flex-wrap gap-1">{[["all", "All"], ["unlinked", "Unlinked"], ["linked", "Linked"]].map(([value,label]) => <Button key={value} size="sm" type="button" variant={filter === value ? "default" : "outline"} onClick={() => { setFilter(value); setSelectedId(null); }}>{label}</Button>)}</div>
              <div role="radiogroup" aria-label="Select Course" className="max-h-[min(42vh,340px)] space-y-2 overflow-y-auto rounded-lg border p-2">
                {coursesQuery.isPending && <p className="p-6 text-center text-sm text-muted-foreground">Loading Courses...</p>}
                {coursesQuery.isError && (
                  <div className="space-y-2 p-6 text-center text-sm" role="alert">
                    <p>Unable to load available Courses.</p>
                    <Button size="sm" variant="outline" onClick={() => void coursesQuery.refetch()}>Retry</Button>
                  </div>
                )}
                {coursesQuery.isSuccess && !candidates.length && <p className="p-6 text-center text-sm text-muted-foreground">No Courses match your search.</p>}
                {coursesQuery.isSuccess && candidates.map((course) => (
                  <label key={course.id} className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 transition-colors hover:bg-muted/60 ${selectedId === course.id ? "border-foreground bg-muted" : "border-transparent"}`}>
                    <input type="radio" name="syllabus-link-course" value={course.id} checked={selectedId === course.id}
                      onChange={() => setSelectedId(course.id)} disabled={linkMutation.isPending} className="size-4 accent-foreground" />
                    <span className="min-w-0 flex-1 text-sm font-medium"><span className="block truncate">{course.name}</span><span className="block text-xs font-normal text-muted-foreground">{syllabus?.courses.some(c => c.id === course.id) ? "Linked here · edit mapping" : `${course.syllabusIds?.length ?? 0} linked Syllabuses`}</span></span>
                    <span className="shrink-0 text-xs text-muted-foreground">{course.status}{!course.active ? " · Inactive" : ""}</span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
        {!review && <DialogFooter className="p-5 pt-0">
          <Button variant="outline" onClick={close} disabled={linkMutation.isPending}>Cancel</Button>
          <Button disabled={!eligible || !selected || linkMutation.isPending || coursesQuery.isFetching}
            onClick={() => setReview(true)}>
            {linkMutation.isPending && <Loader2 className="size-4 animate-spin" />} {existing ? "Edit mapping" : "Next"}
          </Button>
        </DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

function MappingStep({ syllabusId, courseId, existing, pending, onBack, onSave }: { syllabusId: number; courseId: number; existing: boolean; pending: boolean; onBack: () => void; onSave: (pairs: MappingPair[]) => void }) {
  const preview = useQuery({ queryKey: ["syllabus-course-mapping", syllabusId, courseId], queryFn: () => syllabusExtrasApi.mapping(syllabusId, courseId), retry: false, staleTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false });
  if (preview.isPending || preview.isFetching) return <p className="p-5 text-sm">Loading Topics and Lessons…</p>;
  if (preview.isError || !preview.data) return <div className="space-y-3 p-5"><p className="text-sm text-destructive">Unable to load mapping.</p><Button variant="outline" onClick={onBack}>Back</Button><Button variant="outline" onClick={() => void preview.refetch()}>Retry</Button></div>;
  return <MappingEditor key={`${syllabusId}-${courseId}`} preview={preview.data} syllabusId={syllabusId} courseId={courseId} existing={existing} pending={pending} onBack={onBack} onSave={onSave} />;
}

function MappingEditor({ preview, syllabusId, courseId, existing, pending, onBack, onSave }: { preview: MappingPreview; syllabusId: number; courseId: number; existing: boolean; pending: boolean; onBack: () => void; onSave: (pairs: MappingPair[]) => void }) {
  const [pairs, setPairs] = useState(preview.mappings);
  const covered = new Set(pairs.map(p => p.topicId)).size;
  const ai = useMutation({ mutationFn: () => syllabusExtrasApi.suggestMapping(syllabusId, courseId), onSuccess: result => { setPairs(previous => [...previous, ...result.filter(p => !previous.some(x => x.topicId === p.topicId && x.lessonId === p.lessonId))]); toast.success("Suggestions added. Review before saving."); }, onError: () => toast.error("AI unavailable. Continue with manual mapping.") });
  const busy = pending || ai.isPending;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-medium">Topic mapping · {covered}/{preview.topics.length} ({preview.topics.length ? Math.round(covered / preview.topics.length * 100) : 0}%)</p><p className="text-xs text-muted-foreground">Select relevant Lessons. Partial coverage is allowed.</p></div><Button type="button" variant="outline" size="sm" disabled={busy || !preview.topics.length || !preview.lessons.length} onClick={() => ai.mutate()}>{ai.isPending ? "Suggesting…" : "AI Suggest Mapping"}</Button></div>
    <div className="max-h-[48vh] overflow-y-auto space-y-2 rounded-md border p-2">
      {preview.topics.map(topic => { const chosen = pairs.filter(p => p.topicId === topic.id); return <details key={topic.id} className="rounded-md border p-2"><summary className="cursor-pointer text-sm font-medium">{topic.title} <span className="text-xs font-normal text-muted-foreground">· {chosen.length} Lesson(s) · {topic.section}</span></summary><div className="mt-2 space-y-1 max-h-52 overflow-y-auto">{preview.lessons.map(lesson => <label key={lesson.id} className="flex items-center gap-2 text-xs p-1"><input type="checkbox" disabled={busy} checked={chosen.some(p => p.lessonId === lesson.id)} onChange={e => setPairs(old => e.target.checked ? [...old, { topicId: topic.id, lessonId: lesson.id }] : old.filter(p => p.topicId !== topic.id || p.lessonId !== lesson.id))} />{lesson.section} · {lesson.title}</label>)}{!preview.lessons.length && <p className="text-xs text-muted-foreground">No active Lessons.</p>}</div></details>; })}
      {!preview.topics.length && <p className="p-3 text-sm text-muted-foreground">No active Topics.</p>}
    </div>
    <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onBack}>Back</Button><Button type="button" disabled={busy} onClick={() => { if (covered < preview.topics.length && !window.confirm("Save with partial Topic coverage?")) return; onSave(pairs); }}>{pending ? "Saving…" : existing ? "Save mapping" : "Link Course"}</Button></DialogFooter>
  </div>;
}
