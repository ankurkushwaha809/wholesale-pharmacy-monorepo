import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "react-hot-toast";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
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
    default: "KureMedi | India's Leading Pharmaceutical B2B Hub",
    template: "%s | KureMedi",
  },
  description:
    "KureMedi is India's premier B2B pharmaceutical procurement platform. Buy genuine medicines, healthcare products, and surgical supplies at best wholesale prices. Trusted by pharmacies and doctors across India.",
  keywords: [
    "B2B Pharmacy India",
    "Pharmaceutical Procurement",
    "Wholesale Medicine Online",
    "Medicine Supply Chain",
    "KureMedi Healthcare",
    "Buy Medicines in Bulk",
    "Generic Medicine Distributor",
    "Pharma Procurement App"
  ],
  metadataBase: new URL("https://www.kuremedi.com"),
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: "/icon.png",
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
          <main className="min-h-screen">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
