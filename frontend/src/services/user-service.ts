import { apiFetch } from "./api-client";
import type { UserMe } from "@/types/api";

export const userService = {
  getMe(): Promise<UserMe> {
    return apiFetch<UserMe>("/users/me");
  },
};
