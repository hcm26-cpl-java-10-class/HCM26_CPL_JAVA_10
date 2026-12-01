import { screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import type { renderAt } from "@/test/render";

export const masterTrainerField = () => screen.getByRole("combobox", { name: /^Giảng viên chính/i });

export async function chooseMasterTrainer(user: ReturnType<typeof renderAt>["user"], name: string) {
    const field = masterTrainerField();
    await waitFor(() => expect(field).toBeEnabled());
    await user.click(field);
    await user.click(screen.getByRole("option", { name }));
}
