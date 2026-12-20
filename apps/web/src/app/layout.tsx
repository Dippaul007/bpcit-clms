import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
// @ts-expect-error Next.js processes this global CSS import.
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "BPCIT Central Library | College Library Management System",
  description: "Digital Library Portal for Bipradas Pal Chowdhury Institute of Technology",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BPCIT Library",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0f172a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} overflow-x-hidden antialiased`}>
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}