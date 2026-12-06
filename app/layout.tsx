import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "./globals.css";
import { getUser, databaseConfigured } from "@/lib/db";
import { appOrigin } from "@/lib/app-origin";
import { AppProvider } from "@/components/app-provider";
import { Header, Brand } from "@/components/header";
export const metadata: Metadata = {
  metadataBase: new URL(appOrigin()),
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
  const user = await getUser((await cookies()).get("session")?.value);
  return (
    <html lang="en">
      <body>
        <AppProvider
          initialUser={user}
          accountsAvailable={databaseConfigured()}
        >
          <a className="skip" href="#main">
            Skip to content
          </a>
          <Header />
          <main id="main">
            {!databaseConfigured() && (
              <p className="service-notice" role="status">
                Preview: accounts, coaching requests, and messaging are not
                available yet.
              </p>
            )}
            {children}
          </main>
          <footer>
            <Brand />
            <span>Every ride has a reason.</span>
            <small>© {new Date().getFullYear()} Ashish Sherpa</small>
          </footer>
        </AppProvider>
      </body>
    </html>
  );
}
