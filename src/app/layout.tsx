import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { themeCss, BASE } from "@/theme/themes";
import { THEME_COOKIE, decodeTheme } from "@/theme/cookie";
import { ServiceWorkerRegistrar } from "@/components/service-worker-registrar";
import { t } from "@/i18n";

export const metadata: Metadata = {
  title: { default: t("app.name"), template: `%s · ${t("app.name")}` },
  description: t("app.tagline"),
  applicationName: t("app.name"),
  appleWebApp: { capable: true, title: t("app.name"), statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BASE.light.background },
    { media: "(prefers-color-scheme: dark)", color: BASE.dark.background },
  ],
};

const css = themeCss();

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { accent, mode } = decodeTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="en" data-accent={accent} data-mode={mode} className="h-full antialiased">
      <head>
        <style id="pf-themes" dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
