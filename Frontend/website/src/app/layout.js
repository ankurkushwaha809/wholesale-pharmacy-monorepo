import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "react-hot-toast";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import BottomNav from "@/components/BottomNav";
import Providers from "@/components/Providers";
import GlobalKycPendingBanner from "@/components/GlobalKycPendingBanner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: {
    default: "KureMedi | Wholesale Pharmacy & Bulk Medicine Supply India",
    template: "%s | KureMedi",
  },
  description:
    "KureMedi is India's leading B2B wholesale medicine platform. Bulk buy pharmaceutical products, surgical supplies, and generic medicines at factory prices. The trusted supply chain partner for pharmacies and hospitals.",
  keywords: [
    "B2B Pharmacy India",
    "Pharmaceutical Procurement",
    "Wholesale Medicine Online",
    "Medicine Supply Chain",
    "KureMedi Healthcare",
    "Bulk Buy Medicines",
    "Wholesale Pharma Distributor",
    "Generic Medicine Wholesaler India",
    "Surgical Supplies Bulk",
    "Medicine Procurement App"
  ],
  metadataBase: new URL("https://www.kuremedi.com"),
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: "/icon.png",
  },
  verification: {
    google: "google80f5201d20519148",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: "KureMedi | India's Leading Pharmaceutical B2B Hub",
    description:
      "Procure genuine medicines at best wholesale prices. Join India's fastest growing pharmaceutical B2B network.",
    url: "https://www.kuremedi.com",
    siteName: "KureMedi",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "KureMedi B2B Pharmacy Platform",
      },
    ],
    locale: "en_IN",
    type: "website",
    },
  twitter: {
    card: "summary_large_image",
    title: "KureMedi | B2B Pharmaceutical Procurement",
    description:
      "Quality healthcare solutions at wholesale prices. The trusted partner for Indian pharmacies.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body
        suppressHydrationWarning
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Providers>
          <Toaster position="top-center" toastOptions={{ duration: 4000 }} />
          <Header />
          <main className="min-h-screen pb-20 md:pb-0">{children}</main>
          <BottomNav />
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
