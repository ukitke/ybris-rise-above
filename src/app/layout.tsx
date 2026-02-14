import type { Metadata } from "next";
import { Press_Start_2P, VT323 } from "next/font/google"; // Import Pixel Fonts
import "./globals.css";

const pressStart2P = Press_Start_2P({
  weight: "400",
  variable: "--font-press-start-2p",
  subsets: ["latin"],
});

const vt323 = VT323({
  weight: "400",
  variable: "--font-vt323",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Ybris: Rise Above",
  description: "Ybris: Rise Above",
};

import DiscordProvider from "@/components/DiscordProvider";
import ErrorBoundary from "@/components/ErrorBoundary";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${pressStart2P.variable} ${vt323.variable} antialiased font-sans`}
      >
        <ErrorBoundary>
          <DiscordProvider>
            {children}
          </DiscordProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
