import type { Metadata, Viewport } from "next";
import { Courier_Prime, Public_Sans } from "next/font/google";
import { ServiceWorker } from "@/components/install";
import "./globals.css";

const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public-sans" });
const courierPrime = Courier_Prime({ subsets: ["latin"], weight: "400", variable: "--font-courier-prime" });

export const metadata: Metadata = {
  title: { default: "MedLegal AI Workspace", template: "%s | MedLegal AI Workspace" },
  description: "Turn medicolegal case records into a draft, then check every AI claim against its source.",
  appleWebApp: { capable: true, title: "MedLegal AI" },
};

export const viewport: Viewport = { themeColor: "#0e5560", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${publicSans.variable} ${courierPrime.variable}`}>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
