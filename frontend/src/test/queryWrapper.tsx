import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/** Wrapper renderHook dengan QueryClient baru (tanpa retry) per test. */
export function createQueryWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return { queryClient, Wrapper };
}
