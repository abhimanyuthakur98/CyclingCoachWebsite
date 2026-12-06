import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "./globals.css";
import { getUser } from "@/lib/db";
import { AppProvider } from "@/components/app-provider";
import { Header, Brand } from "@/components/header";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3100"),
  title: {
    default: "Sherpa Cycling — Every ride. A stronger you.",
    template: "%s | Sherpa Cycling",
  },
  description:
    "Cycling coaching with Ashish Sherpa. Choose your support, build your next chapter, and connect directly with your coach.",
  icons: { icon: "/favicon.svg" },
  openGraph: {
    title: "Sherpa Cycling — Every ride. A stronger you.",
    description: "Cycling coaching with Ashish Sherpa.",
    images: ["/hero.jpg"],
  },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1459e6",
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = getUser((await cookies()).get("session")?.value);
  return (
    <html lang="en">
      <body>
        <AppProvider initialUser={user}>
          <a className="skip" href="#main">
            Skip to content
          </a>
          <Header />
          <main id="main">{children}</main>
          <footer>
            <Brand />
            <span>Every ride has a reason.</span>
            <small>
              © {new Date().getFullYear()} Ashish Sherpa · Local preview
            </small>
          </footer>
        </AppProvider>
      </body>
    </html>
  );
}
