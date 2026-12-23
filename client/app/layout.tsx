import { AppProviders } from "@/components/providers/app-providers";
import { siteMetadataBase } from "@/lib/site-url";
import type { Metadata, Viewport } from "next";
import {
  Geist_Mono,
  Inter,
  Montserrat,
  Playfair_Display,
} from "next/font/google";
import "./globals.css";
import "./v26-public.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: siteMetadataBase(),
  title: {
    default: "MovieTelle",
    template: "%s · MovieTelle",
  },
  description:
    "Short-term rental operations and digital guest self check-in, in one calm workspace.",
  icons: {
    icon: [
      { url: "/favicons/favicon.svg", type: "image/svg+xml" },
      { url: "/favicons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    shortcut: "/favicons/favicon.ico",
    apple: [{ url: "/favicons/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/favicons/site.webmanifest",
  other: {
    "msapplication-TileImage": "/favicons/mstile-150x150.png",
    "msapplication-TileColor": "#FFFFFF",
  },
  openGraph: {
    title: "MovieTelle",
    type: "website",
    images: [
      {
        url: "/social/og-image-1200x630.png",
        width: 1200,
        height: 630,
        alt: "MovieTelle",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/social/og-image-1200x630.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${montserrat.variable} ${playfairDisplay.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
