import { userApi, type UserSmartCreationResult } from "@/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMutation } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useState } from "react";

interface SmartUserCreationPanelProps {
  onApply: (details: UserSmartCreationResult) => void;
}

export function SmartUserCreationPanel({ onApply }: SmartUserCreationPanelProps) {
  const [profile, setProfile] = useState("");
  const extraction = useMutation({
    mutationFn: () => userApi.extractForCreation(profile.trim()),
  });
  const error = extraction.error as {
    response?: { data?: { message?: string; detail?: string } };
  } | null;

  return (
    <section className="grid gap-3 rounded-lg border p-4" aria-labelledby="smart-user-creation-title">
      <div>
        <h2 id="smart-user-creation-title" className="font-medium">AI hỗ trợ điền thông tin</h2>
        <p className="text-sm text-muted-foreground">
          Dán nội dung CV hoặc mô tả hồ sơ. AI chỉ trích xuất thông tin được nêu rõ; nội dung sẽ được gửi tới Gemini.
          Kiểm tra lại các trường sau khi áp dụng. Role, phòng ban và mật khẩu do bạn nhập.
        </p>
      </div>
      <Textarea
        aria-label="Nội dung CV hoặc hồ sơ"
        value={profile}
        maxLength={12000}
        rows={5}
        placeholder="Dán nội dung CV hoặc mô tả hồ sơ tại đây..."
        onChange={(event) => {
          setProfile(event.target.value);
          extraction.reset();
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={!profile.trim() || extraction.isPending}
          onClick={() => extraction.mutate()}
        >
          <Sparkles className="h-4 w-4" />
          {extraction.isPending ? "Đang phân tích..." : "Trích xuất thông tin"}
        </Button>
        {extraction.data && (
          <Button type="button" onClick={() => onApply(extraction.data)}>
            Điền vào biểu mẫu
          </Button>
        )}
      </div>
      {extraction.isError && (
        <p role="alert" className="text-sm text-destructive">
          {error?.response?.data?.message
            || error?.response?.data?.detail
            || "Không thể trích xuất thông tin. Vui lòng thử lại."}
        </p>
      )}
      {extraction.data && (
        <p className="text-sm text-muted-foreground">
          Đã trích xuất. Bấm “Điền vào biểu mẫu” để áp dụng; AI không tự tạo tài khoản.
        </p>
      )}
    </section>
  );
}
