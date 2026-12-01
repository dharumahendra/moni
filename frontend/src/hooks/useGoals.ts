"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "@/lib/api";
import type { Goal, GoalInput } from "@/types/api";

/** "open" = default API (ACTIVE + ACHIEVED), "CANCELLED" = yang dibatalkan. */
export type GoalListFilter = "open" | "CANCELLED";

export const goalKeys = {
  all: ["goals"] as const,
  list: (filter: GoalListFilter) => ["goals", "list", filter] as const,
  detail: (id: string) => ["goals", "detail", id] as const,
};

export function useGoals(filter: GoalListFilter = "open") {
  return useQuery({
    queryKey: goalKeys.list(filter),
    queryFn: async () => {
      const { goals } = await request<{ goals: Goal[] }>({
        url: "/goals",
        params: filter === "CANCELLED" ? { status: "CANCELLED" } : undefined,
      });
      return goals;
    },
  });
}

export function useGoal(id: string) {
  return useQuery({
    queryKey: goalKeys.detail(id),
    queryFn: async () => (await request<{ goal: Goal }>({ url: `/goals/${id}` })).goal,
  });
}

function useInvalidateGoals() {
  const queryClient = useQueryClient();
  return (goal?: Goal) => {
    if (goal) queryClient.setQueryData(goalKeys.detail(goal.id), goal);
    return queryClient.invalidateQueries({ queryKey: goalKeys.all });
  };
}

export function useCreateGoal() {
  const invalidate = useInvalidateGoals();
  return useMutation({
    mutationFn: async (input: GoalInput) =>
      (await request<{ goal: Goal }>({ url: "/goals", method: "POST", data: input })).goal,
    onSuccess: (goal) => invalidate(goal),
  });
}

/** PUT parsial: kirim hanya field yang berubah. */
export function useUpdateGoal(id: string) {
  const invalidate = useInvalidateGoals();
  return useMutation({
    mutationFn: async (changes: Partial<GoalInput>) =>
      (await request<{ goal: Goal }>({ url: `/goals/${id}`, method: "PUT", data: changes })).goal,
    onSuccess: (goal) => invalidate(goal),
  });
}

/** Soft delete: status menjadi CANCELLED. */
export function useCancelGoal() {
  const invalidate = useInvalidateGoals();
  return useMutation({
    mutationFn: (id: string) => request<void>({ url: `/goals/${id}`, method: "DELETE" }),
    onSuccess: () => invalidate(),
  });
}
