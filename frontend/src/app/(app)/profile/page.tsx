import type { Metadata } from "next";
import { ProfileOverview } from "@/components/profile/ProfileOverview";

// Butuh sesi di browser; lihat (app)/layout.tsx.
export const instant = false;

export const metadata: Metadata = { title: "Profil · MONI" };

export default function ProfilePage() {
  return <ProfileOverview />;
}
