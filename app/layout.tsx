import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SignalGEO · AI Search Visibility Operating System",
  description: "Cross-model GEO monitoring, citation intelligence, competitive insights, and content opportunities.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
