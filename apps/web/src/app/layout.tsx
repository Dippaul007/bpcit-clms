import type { Metadata } from "next";
import { Inter } from "next/font/google";
// @ts-expect-error CSS imports are handled by Next.js.
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "BPCIT Central Library | College Library Management System",
  description: "Digital Library Portal for Bipradas Pal Chowdhury Institute of Technology",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
