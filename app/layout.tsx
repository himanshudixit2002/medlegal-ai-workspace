import type { Metadata } from "next";
import { Courier_Prime, Public_Sans } from "next/font/google";
import "./globals.css";

const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public-sans" });
const courierPrime = Courier_Prime({ subsets: ["latin"], weight: "400", variable: "--font-courier-prime" });

export const metadata: Metadata = {
  title: { default: "MedLegal AI Workspace", template: "%s | MedLegal AI Workspace" },
  description: "Review synthetic medicolegal case records with Claude.",
  robots: { index: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${publicSans.variable} ${courierPrime.variable}`}>
      <body>{children}</body>
    </html>
  );
}
