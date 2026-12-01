import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";

export const metadata: Metadata = { title: "Daftar · MONI" };

export default function RegisterPage() {
  return <AuthCard mode="register" />;
}
