"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request, requestPage } from "@/lib/api";
import type { Alert } from "@/types/api";
import { alertKeys, dashboardKeys } from "./queryKeys";

/** Peringatan terbaru dulu (maks 100). */
export function useAlerts(unreadOnly: boolean) {
  return useQuery({
    queryKey: alertKeys.list(unreadOnly),
    queryFn: async () =>
      (
        await requestPage<{ alerts: Alert[] }>({
          url: "/alerts",
          params: { perPage: 100, ...(unreadOnly && { isRead: false }) },
        })
      ).data.alerts,
  });
}

/** Tandai sudah dibaca; daftar dan dashboard dimuat ulang. */
export function useMarkAlertRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await request<{ alert: Alert }>({ url: `/alerts/${id}/read`, method: "PATCH" })).alert,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: alertKeys.all }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]),
  });
}
