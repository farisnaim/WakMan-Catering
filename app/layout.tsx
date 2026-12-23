import { siteOrigin } from "@/lib/site";
import type { Metadata } from "next";
import "./globals.css"; // Sesuaikan path fail CSS global anda jika perlu

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: {
    default: "Wak Man Catering | Katering Majlis & Kenduri",
    template: "%s · Wak Man Catering",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "WakMan",
    statusBarStyle: "default",
  },
  openGraph: {
    siteName: "Wak Man Catering",
    locale: "ms_MY",
    type: "website",
    images: ["/icon.png"],
  },
  description: "Sajian Tempahan & Perkhidmatan Katering Terbaik",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ms">
      <body className="bg-slate-950 text-slate-100 antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}
