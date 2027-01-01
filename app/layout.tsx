import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { ErrorReports } from "@/shared/ErrorReports";
import { StillHere } from "@/shared/StillHere";
import { WakeSound } from "@/shared/WakeSound";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "700"],
});

const title = "Endigo: the daily word chain";
const description =
  "Chain words that fit today's category, each starting with the last letter of the one before. Rarer words score more.";

export const metadata: Metadata = {
  title,
  description,
  // What shows when someone shares the link. The picture is app/opengraph-image.png.
  openGraph: { title, description, siteName: "Endigo", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#1B1648",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Browser extensions (coupon finders, password managers…) often add their own attributes to
    // <html> and <body> before the page loads; this stops React warning about changes it didn't make.
    // It only covers these two tags' own attributes, not anything inside them.
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col bg-ink font-sans text-paper" suppressHydrationWarning>
        {children}
        <WakeSound />
        <ErrorReports />
        <StillHere />
      </body>
    </html>
  );
}
