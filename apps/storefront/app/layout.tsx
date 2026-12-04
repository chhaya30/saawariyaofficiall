import type { Metadata } from "next";
import { Playfair_Display, Lato } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/components/store-provider";

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-playfair",
});

const lato = Lato({
  subsets: ["latin"],
  weight: ["300", "400", "700", "900"],
  display: "swap",
  variable: "--font-lato",
});

export const metadata: Metadata = {
  title: "Saawariya — Heirlooms for the modern Indian woman",
  description: "Thoughtfully crafted Indian occasionwear, made for your moments that matter.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className={`${playfairDisplay.variable} ${lato.variable} font-sans antialiased`}><StoreProvider>{children}</StoreProvider></body></html>;
}
