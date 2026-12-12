import { useQuery } from "@tanstack/react-query";
import { userService } from "@/services/user-service";

export const userKeys = {
  me: ["users", "me"] as const,
};

export function useCurrentUser() {
  return useQuery({
    queryKey: userKeys.me,
    queryFn: () => userService.getMe(),
    staleTime: 5 * 60 * 1000,
  });
}
