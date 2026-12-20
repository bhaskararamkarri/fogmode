import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { OpsShell } from "@/components/OpsShell";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f3ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d14" },
  ],
};

export const metadata: Metadata = {
  title: "Fog Mode — Will You Catch Your Next Train?",
  description:
    "Fog Mode watches your first train and warns you early before you miss your second train.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Fog Mode",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${plusJakartaSans.variable} ${ibmPlexMono.variable} font-sans text-[14px] leading-[22px]`}
      >
        <OpsShell>{children}</OpsShell>
      </body>
    </html>
  );
}
