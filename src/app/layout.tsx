import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Context Home",
  description: "A private, role-aware personal workspace.",
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nocache: true,
  },
};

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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
