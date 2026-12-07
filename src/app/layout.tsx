import type { Metadata, Viewport } from "next";
import { Manrope, Tenor_Sans, Unbounded } from "next/font/google";
import "./globals.css";
import { PHONE } from "@/lib/content";
import { SITE_URL } from "@/lib/site";
import { THEME_INIT_SCRIPT } from "@/lib/themes";
import ThemeSwitcher from "@/components/ThemeSwitcher";
import ConsentBanner from "@/components/ConsentBanner";
import ConsentAnalytics from "@/components/ConsentAnalytics";
import StageMount from "@/components/three/StageMount";
import { ViewTransition } from "react";

const display = Unbounded({
  variable: "--font-display-face",
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600"],
});

const sans = Manrope({
  variable: "--font-sans-face",
  subsets: ["latin", "cyrillic"],
});

/** Мелкие подписи капсом и цифры (класс font-mono — имя историческое, шрифт не моноширинный). */
const label = Tenor_Sans({
  variable: "--font-label-face",
  subsets: ["latin", "cyrillic"],
  weight: "400",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "I-agency — digital-студия: дизайн, 3D, разработка",
  description:
    "I-agency делает иммерсивные сайты с 3D, Telegram-боты и ИИ-ассистентов, подключает магазины к маркетплейсам и сопровождает проекты после запуска.",
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: "I-agency",
  },
};

/** Микроразметка Organization для поисковиков. */
const ORG_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "I-agency",
  url: SITE_URL,
  logo: `${SITE_URL}/brand/i-agency-mark-black.svg`,
  telephone: PHONE.href.replace("tel:", ""),
  description: "Digital-студия: дизайн, 3D и разработка сайтов.",
};

export const viewport: Viewport = {
  themeColor: "#e9ecef",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: скрипт темы меняет data-theme у <html> до гидратации.
    <html lang="ru" className={`${display.variable} ${sans.variable} ${label.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        {/* Общий 3D-холст на весь сайт; при переходе между страницами текст растворяется (globals.css). */}
        <StageMount />
        <ViewTransition default="page">{children}</ViewTransition>
        <ThemeSwitcher />
        <ConsentBanner />
        <ConsentAnalytics />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORG_JSON_LD) }}
        />
      </body>
    </html>
  );
}
