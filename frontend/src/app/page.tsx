import { redirect } from "next/navigation";
import { HOME_PATH } from "@/lib/routes";

// Beranda = dashboard. Kalau belum login, guard di grup (app) yang mengarahkan ke /login.
export default function Home() {
  redirect(HOME_PATH);
}
