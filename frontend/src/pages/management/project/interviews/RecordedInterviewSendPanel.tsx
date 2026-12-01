import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ClipboardList, Mail, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Link } from "react-router-dom";

export function RecordedInterviewSendPanel() {
  const queryClient = useQueryClient();
  const [channel, setChannel] = useState<"system" | "email">("system");
  const [typeId, setTypeId] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<number[]>([]);
  const [emailInput, setEmailInput] = useState("");
  const [sentCount, setSentCount] = useState<number | null>(null);
  const typesQuery = useQuery({ queryKey: ["mock-interviews", "types"], queryFn: mockInterviewApi.getTypes });
  const recipientsQuery = useQuery({ queryKey: ["mock-interviews", "recorded-recipients"], queryFn: mockInterviewApi.getRecordedInterviewRecipients });
  const addresses = useMemo(() => [...new Set(emailInput.split(/[\n,;]+/).map((value) => value.trim()).filter(Boolean))], [emailInput]);
  const hasInvalidEmail = addresses.some((email) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
  const sendMutation = useMutation({
    mutationFn: () => mockInterviewApi.createRecordedInterviewInvitations({
      interviewTypeId: Number(typeId),
      recipients: channel === "system"
        ? selectedUsers.map((userId) => ({ userId }))
        : addresses.map((email) => ({ email })),
    }),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] }),
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded-mine"] }),
      ]);
      const delivery = channel === "system" ? "in-app notification(s)" : "email(s) queued";
      toast.success(`${result.length} interview(s) sent. ${delivery}.`);
      setSentCount(result.length);
      setSelectedUsers([]);
      setEmailInput("");
    },
    onError: () => toast.error("Could not send the interview. Check the recipients and try again."),
  });

  const canSend = Boolean(typeId) && (channel === "system" ? selectedUsers.length > 0 : addresses.length > 0 && addresses.length <= 100 && !hasInvalidEmail);
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button size="sm" variant="ghost" className="-ml-2" asChild>
            <Link to="/interviews"><ArrowLeft className="mr-2 size-4" />Back to Mock Interviews</Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to="/interviews/recordings"><ClipboardList className="mr-2 size-4" />View sent interviews</Link>
          </Button>
        </div>
        <CardTitle>Send an interview</CardTitle>
        <CardDescription>Choose an existing interview format. Recipients answer its questions asynchronously on camera.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {sentCount != null && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-4 text-sm dark:bg-slate-900">
          <p>{sentCount} recorded interview invitation(s) sent. Track submissions and review videos from the recordings page.</p>
          <Button size="sm" variant="outline" asChild><Link to="/interviews/recordings">Open recordings</Link></Button>
        </div>}
        <label className="grid gap-1.5 text-sm font-medium">Interview format
          <select className="h-10 rounded-lg border bg-background px-3" value={typeId} onChange={(event) => setTypeId(event.target.value)}>
            <option value="">Select a question set</option>{typesQuery.data?.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Delivery channel">
          <Button type="button" variant={channel === "system" ? "default" : "outline"} onClick={() => setChannel("system")}><Users className="mr-2 size-4" />System users</Button>
          <Button type="button" variant={channel === "email" ? "default" : "outline"} onClick={() => setChannel("email")}><Mail className="mr-2 size-4" />Gmail / any email</Button>
        </div>
        {channel === "system" ? (
          <div className="max-h-64 space-y-1 overflow-auto rounded-xl border p-2">
            {recipientsQuery.data?.map((user) => <label key={user.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-muted">
              <input type="checkbox" checked={selectedUsers.includes(user.id)} onChange={(event) => setSelectedUsers((current) => event.target.checked ? [...current, user.id] : current.filter((id) => id !== user.id))} />
              <span>{user.name} <span className="text-muted-foreground">({user.email})</span></span>
            </label>)}
            {recipientsQuery.isPending && <p role="status" className="p-3 text-sm text-muted-foreground">Loading system users…</p>}
            {recipientsQuery.isError && <div role="alert" className="p-3 text-sm">Could not load system users. <Button size="sm" variant="outline" onClick={() => void recipientsQuery.refetch()}>Retry</Button></div>}
            {!recipientsQuery.isPending && !recipientsQuery.isError && recipientsQuery.data?.length === 0 && <p className="p-3 text-sm text-muted-foreground">No active student accounts are available.</p>}
          </div>
        ) : (
          <label className="grid gap-1.5 text-sm font-medium">Email addresses
            <textarea className="min-h-28 rounded-lg border bg-background p-3 font-normal" value={emailInput} onChange={(event) => setEmailInput(event.target.value)} placeholder="One address per line; commas and semicolons also work" />
            <span className="text-xs font-normal text-muted-foreground">Send to up to 100 recipients at a time, including people without an account. Each address receives its own private interview link.</span>
            {(hasInvalidEmail || addresses.length > 100) && <span role="alert" className="text-xs font-normal">{addresses.length > 100 ? "A batch can contain at most 100 email addresses." : "Check the email address format."}</span>}
          </label>
        )}
        <Button disabled={!canSend || sendMutation.isPending} onClick={() => sendMutation.mutate()}>
          {channel === "system" ? <Users className="mr-2 size-4" /> : <Mail className="mr-2 size-4" />}
          {sendMutation.isPending ? "Sending…" : "Send interview"}
        </Button>
      </CardContent>
    </Card>
  );
}
