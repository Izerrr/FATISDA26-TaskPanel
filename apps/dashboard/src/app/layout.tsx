import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { GuildProvider } from "@/components/providers/GuildProvider";
import { SemesterProvider } from "@/components/providers/SemesterProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { SessionManager } from "@/components/providers/SessionManager";
import { ToastProvider } from "@/components/providers/ToastProvider";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { NetworkStatus } from "@/components/ui/NetworkStatus";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0b0e" },
  ],
  width: "device-width",
  initialScale: 1,
};

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://ftsduaenam.web.id";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "TaskPanel FTSDUAENAM - Task & Schedule Workspace",
    template: "%s | TaskPanel FTSDUAENAM",
  },
  description:
    "Platform all-in-one mahasiswa FTSDUAENAM (FATISDA UNS Angkatan 2026): manajemen tugas kuliah, jadwal harian, jadwal ujian UTS & UAS, serta vault materi terintegrasi.",
  applicationName: "TaskPanel",
  authors: [{ name: "FTSDUAENAM Tech Team" }],
  generator: "Next.js",
  keywords: [
    "FTSDUAENAM",
    "FATISDA UNS",
    "TaskPanel",
    "Jadwal Kuliah UNS",
    "Jadwal UTS FTSDUAENAM",
    "Jadwal UAS FTSDUAENAM",
    "Informatika UNS",
    "Sains Data UNS",
    "Manajemen Tugas Mahasiswa",
  ],
  creator: "FTSDUAENAM",
  publisher: "FTSDUAENAM",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: "/",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/icon.svg",
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: appUrl,
    siteName: "TaskPanel FTSDUAENAM",
    title: "TaskPanel FTSDUAENAM - Task & Schedule Workspace",
    description:
      "Platform all-in-one mahasiswa FTSDUAENAM: manajemen tugas kuliah, jadwal harian, jadwal ujian UTS & UAS, serta vault materi terintegrasi.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "TaskPanel FTSDUAENAM Preview",
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "TaskPanel FTSDUAENAM - Task & Schedule Workspace",
    description:
      "Platform all-in-one mahasiswa FTSDUAENAM: manajemen tugas, jadwal kuliah, UTS & UAS, dan vault materi.",
    images: ["/og-image.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "TaskPanel",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={inter.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                const t = localStorage.getItem('fatisda_theme');
                if (t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
                  document.documentElement.classList.add('dark');
                  document.documentElement.style.colorScheme = 'dark';
                } else {
                  document.documentElement.classList.remove('dark');
                  document.documentElement.style.colorScheme = 'light';
                }
              } catch (_) {}
            `,
          }}
        />
      </head>
      <body className={inter.className}>
        <ThemeProvider>
          <AuthProvider>
            <SessionManager>
              <GuildProvider>
                <SemesterProvider>
                  <ToastProvider>
                    {children}
                    <InstallPrompt />
                    <NetworkStatus />
                  </ToastProvider>
                </SemesterProvider>
              </GuildProvider>
            </SessionManager>
          </AuthProvider>
        </ThemeProvider>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function() {});
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
