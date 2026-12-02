"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "@/lib/api";
import { dashboardKeys } from "./queryKeys";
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

/** Urutan sama dengan API: tanggal berangkat terdekat dulu. */
function byTargetDate(a: Goal, b: Goal) {
  return a.targetDate.localeCompare(b.targetDate);
}

/**
 * Setelah simpan/batal: perbarui cache dari respons server dulu supaya daftar langsung benar saat
 * kembali ke /goals (request ke backend bisa makan beberapa detik), lalu muat ulang di latar belakang.
 */
function useSyncGoals() {
  const queryClient = useQueryClient();
  return ({ saved, cancelledId }: { saved?: Goal; cancelledId?: string }) => {
    if (saved) {
      queryClient.setQueryData(goalKeys.detail(saved.id), saved);
      queryClient.setQueryData<Goal[]>(goalKeys.list("open"), (list) =>
        list ? [...list.filter((g) => g.id !== saved.id), saved].sort(byTargetDate) : list,
      );
    }
    if (cancelledId) {
      queryClient.setQueryData<Goal[]>(goalKeys.list("open"), (list) => list?.filter((g) => g.id !== cancelledId));
    }
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    return queryClient.invalidateQueries({ queryKey: goalKeys.all });
  };
}

export function useCreateGoal() {
  const sync = useSyncGoals();
  return useMutation({
    mutationFn: async (input: GoalInput) =>
      (await request<{ goal: Goal }>({ url: "/goals", method: "POST", data: input })).goal,
    onSuccess: (goal) => sync({ saved: goal }),
  });
}

/** PUT parsial: kirim hanya field yang berubah. */
export function useUpdateGoal(id: string) {
  const sync = useSyncGoals();
  return useMutation({
    mutationFn: async (changes: Partial<GoalInput>) =>
      (await request<{ goal: Goal }>({ url: `/goals/${id}`, method: "PUT", data: changes })).goal,
    onSuccess: (goal) => sync({ saved: goal }),
  });
}

/** Soft delete: status menjadi CANCELLED. */
export function useCancelGoal() {
  const sync = useSyncGoals();
  return useMutation({
    mutationFn: (id: string) => request<void>({ url: `/goals/${id}`, method: "DELETE" }),
    onSuccess: (_, id) => sync({ cancelledId: id }),
  });
}
