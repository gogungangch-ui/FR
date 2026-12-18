import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Thai, Kanit } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const body = IBM_Plex_Sans_Thai({ subsets: ["thai", "latin"], weight: ["400", "500", "600"], variable: "--font-body" });
const display = Kanit({ subsets: ["thai", "latin"], weight: ["600"], style: ["normal", "italic"], variable: "--font-display" });

export const metadata: Metadata = {
  title: { default: "FoodRunner", template: "%s · FoodRunner" },
  description: "สแกน สั่ง เสิร์ฟ ที่โต๊ะ",
};
export const viewport: Viewport = { themeColor: "#0F0F0F" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={`${body.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
