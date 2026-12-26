import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Gabarito, Schibsted_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";

const text = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-schibsted",
});
const display = Gabarito({ subsets: ["latin"], variable: "--font-gabarito" });

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don't.",
};

export const viewport: Viewport = { themeColor: "#0b4a38" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${display.variable}`}>
      <body className="font-sans antialiased">
        <ClerkProvider
          appearance={{
            variables: { colorPrimary: "#0b4a38", borderRadius: "0.75rem" },
          }}
        >
          <Providers>{children}</Providers>
        </ClerkProvider>
      </body>
    </html>
  );
}
