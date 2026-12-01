import { act, renderHook, waitFor } from "@testing-library/react";
import { goalKeys, useCancelGoal, useCreateGoal, useGoals, useUpdateGoal } from "../useGoals";
import { useLatestRates } from "../useExchangeRates";
import { tokenStore } from "@/lib/api";
import { goalFixture, mockApi, ratesBody } from "@/test/mockAdapter";
import { createQueryWrapper } from "@/test/queryWrapper";

beforeEach(() => tokenStore.set("token"));

describe("useGoals", () => {
  it("default tanpa status, filter dibatalkan memakai ?status=CANCELLED", async () => {
    const calls = mockApi(() => ({ status: 200, data: { data: { goals: [goalFixture()] } } }));
    const { Wrapper } = createQueryWrapper();
    const open = renderHook(() => useGoals(), { wrapper: Wrapper });
    await waitFor(() => expect(open.result.current.data).toHaveLength(1));
    const cancelled = renderHook(() => useGoals("CANCELLED"), { wrapper: Wrapper });
    await waitFor(() => expect(cancelled.result.current.isSuccess).toBe(true));
    expect(calls[0].params).toBeUndefined();
    expect(calls[1].params).toEqual({ status: "CANCELLED" });
  });
});

describe("mutasi goal", () => {
  it("buat goal → POST lalu cache daftar di-invalidate", async () => {
    const calls = mockApi(() => ({ status: 201, data: { data: { goal: goalFixture() } } }));
    const { Wrapper, queryClient } = createQueryWrapper();
    queryClient.setQueryData(goalKeys.list("open"), []);
    const { result } = renderHook(() => useCreateGoal(), { wrapper: Wrapper });
    await act(() =>
      result.current.mutateAsync({ targetCurrency: "AUD", targetDate: "2027-07-01", targetAmount: "25000.50" }),
    );
    expect(calls[0]).toMatchObject({ method: "post", url: "/goals" });
    expect(queryClient.getQueryState(goalKeys.list("open"))?.isInvalidated).toBe(true);
    expect(queryClient.getQueryData(goalKeys.detail("g1"))).toMatchObject({ id: "g1" });
  });

  it("ubah goal → PUT hanya field yang dikirim", async () => {
    const calls = mockApi(() => ({ status: 200, data: { data: { goal: goalFixture({ targetDate: "2027-08-01" }) } } }));
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useUpdateGoal("g1"), { wrapper: Wrapper });
    await act(() => result.current.mutateAsync({ targetDate: "2027-08-01" }));
    expect(calls[0]).toMatchObject({ method: "put", url: "/goals/g1" });
    expect(JSON.parse(calls[0].data)).toEqual({ targetDate: "2027-08-01" });
  });

  it("batalkan goal → DELETE (204 tanpa body)", async () => {
    const calls = mockApi(() => ({ status: 204 }));
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCancelGoal(), { wrapper: Wrapper });
    await act(() => result.current.mutateAsync("g1"));
    expect(calls[0]).toMatchObject({ method: "delete", url: "/goals/g1" });
  });
});

describe("useLatestRates", () => {
  it("mengindeks kurs per mata uang", async () => {
    mockApi(() => ({ status: 200, data: ratesBody() }));
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useLatestRates(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data?.get("AUD")?.rate).toBe("0.0001"));
  });
});
