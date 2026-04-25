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
    default: "KureMedi - Pharmaceutical Excellence",
    template: "%s | KureMedi",
  },
  description: "KureMedi - Your trusted partner in pharmaceutical excellence. Committed to delivering quality healthcare solutions worldwide.",
  metadataBase: new URL("https://www.kuremedi.com"),
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: "/icon.png",
  },
  openGraph: {
    title: "KureMedi - Pharmaceutical Excellence",
    description: "KureMedi - Your trusted partner in pharmaceutical excellence. Committed to delivering quality healthcare solutions worldwide.",
    url: "https://www.kuremedi.com",
    siteName: "KureMedi",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "KureMedi - Pharmaceutical Excellence",
    description: "KureMedi - Your trusted partner in pharmaceutical excellence. Committed to delivering quality healthcare solutions worldwide.",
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
          <GlobalKycPendingBanner />
          <main className="min-h-screen">
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
