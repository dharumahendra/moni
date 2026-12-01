import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MONI",
  description: "Sinking fund proaktif untuk dana keberangkatan ke luar negeri",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
