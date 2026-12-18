import type { Metadata } from "next";
import { getTranslations } from "@/lib/i18n/server";
import { LanguageProvider } from "@/lib/i18n/client";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTranslations();
  return {
    title: "Context Home",
    description: tr("A private, role-aware personal workspace."),
    robots: {
      index: false,
      follow: false,
      noarchive: true,
      nocache: true,
    },
  };
}

const themeBootScript = `
  (function () {
    try {
      var root = document.documentElement;
      var stored = localStorage.getItem("context-home-theme");
      var theme = stored === "light" || stored === "dark"
        ? stored
        : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      var sidebar = localStorage.getItem("context-home-sidebar") === "collapsed"
        ? "collapsed"
        : "expanded";

      root.dataset.theme = theme;
      root.dataset.sidebar = sidebar;
      root.dataset.mobileSidebar = "closed";
      root.classList.toggle("dark", theme === "dark");
      root.style.colorScheme = theme;
    } catch (error) {
      document.documentElement.dataset.theme = "light";
    }
  })();
`;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { locale } = await getTranslations();
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <LanguageProvider locale={locale}>{children}</LanguageProvider>
      </body>
    </html>
  );
}
