import { userApi } from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { UserDTO } from "@/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { UserForm } from "../components/UserForm";
import { SmartUserCreationPanel } from "../components/SmartUserCreationPanel";
import type { UserSmartCreationResult } from "@/api/features/rbac/user.api";
import {
  emptyUserForm,
  extractServerErrors,
  toPayload,
  validateUserForm,
  type FieldErrors,
  type UserFormValues,
} from "../user-form.utils";

export function UserCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<UserFormValues>(emptyUserForm);
  const [errors, setErrors] = useState<FieldErrors>({});

  const createMutation = useMutation({
    mutationFn: (payload: UserDTO) => userApi.create(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["user"] });
      toast.success("Tạo người dùng thành công.");
      navigate("/users");
    },
    onError: (error: unknown) => {
      const { fieldErrors, message } = extractServerErrors(error);
      setErrors(fieldErrors);
      toast.error(message);
    },
  });

  const handleChange = <K extends keyof UserFormValues>(key: K, value: UserFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const applyExtractedDetails = (details: UserSmartCreationResult) => {
    if (details.firstName) handleChange("firstName", details.firstName);
    if (details.lastName) handleChange("lastName", details.lastName);
    if (details.username) handleChange("username", details.username);
    if (details.email) handleChange("email", details.email);
    if (details.employeeCode) handleChange("employeeCode", details.employeeCode);
    if (details.phone) handleChange("phone", details.phone);
    if (details.dateOfBirth) handleChange("dateOfBirth", details.dateOfBirth);
    if (details.gender === "MALE" || details.gender === "FEMALE" || details.gender === "OTHER") {
      handleChange("gender", details.gender);
    }
    if (details.description) handleChange("description", details.description);
    toast.success("Đã điền thông tin trích xuất. Vui lòng kiểm tra trước khi tạo tài khoản.");
  };

  const handleSubmit = () => {
    const clientErrors = validateUserForm(values, "create");
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) {
      toast.error("Vui lòng kiểm tra lại các trường bị lỗi.");
      return;
    }
    createMutation.mutate(toPayload(values, "create"));
  };

  return (
    <MainLayout pathName={{ users: "Người dùng", create: "Tạo mới" }}>
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Tạo người dùng</CardTitle>
          <CardDescription>Nhập thông tin chung và phân quyền cho người dùng mới.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6">
            <SmartUserCreationPanel onApply={applyExtractedDetails} />
            <UserForm
              mode="create"
              values={values}
              errors={errors}
              submitting={createMutation.isPending}
              onChange={handleChange}
              onSubmit={handleSubmit}
              onCancel={() => navigate("/users")}
            />
          </div>
        </CardContent>
      </Card>
    </MainLayout>
  );
}
