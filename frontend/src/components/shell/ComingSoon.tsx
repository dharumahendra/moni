import { Card } from "@/components/ui";
import { copy } from "@/lib/copy";

/** Isi sementara untuk halaman yang belum dibangun (checklist handoff §9). */
export function ComingSoon() {
  return (
    <Card>
      <p className="text-muted">{copy.comingSoon}</p>
    </Card>
  );
}
