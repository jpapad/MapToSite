import type { Metadata, Viewport } from "next";
import { Commissioner, Geist_Mono, Inter, Literata, Roboto_Flex } from "next/font/google";
import "./globals.css";

// Όλες οι γραμματοσειρές υποστηρίζουν ελληνικά (εκτός της mono, μόνο για αριθμούς/κώδικα).
const inter = Inter({ variable: "--font-inter", subsets: ["latin", "greek"], display: "swap" });
const literata = Literata({ variable: "--font-literata", subsets: ["latin", "greek"], display: "swap" });
const commissioner = Commissioner({ variable: "--font-commissioner", subsets: ["latin", "greek"], display: "swap" });
// Φαρδιά γραμματοσειρά τίτλων (άξονας wdth έως 151).
const robotoFlex = Roboto_Flex({ variable: "--font-roboto-flex", subsets: ["latin", "greek"], axes: ["wdth"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "MapToSite Studio", template: "%s · MapToSite Studio" },
  description: "Βρες τοπικές επιχειρήσεις χωρίς website, φτιάξε demo σε λεπτά και διαχειρίσου πελάτες & συνδρομές.",
};

export const viewport: Viewport = {
  themeColor: "#09090a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="el"
      className={`${inter.variable} ${literata.variable} ${commissioner.variable} ${geistMono.variable} ${robotoFlex.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
