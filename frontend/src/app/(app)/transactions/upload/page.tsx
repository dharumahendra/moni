import type { Metadata } from "next";
import { UploadView } from "@/components/upload/UploadView";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Unggah CSV · MONI" };

export default function Page() {
  return <UploadView />;
}
