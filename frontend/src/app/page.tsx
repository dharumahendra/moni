import { RequireAuth } from "@/components/auth/guards";
import { TemporaryHome } from "@/components/auth/TemporaryHome";

export default function Home() {
  return (
    <RequireAuth>
      <TemporaryHome />
    </RequireAuth>
  );
}
