import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";

const inter = Inter({ subsets: ["latin"], display: "swap" });

const API_ORIGIN = (() => {
  try {
    const raw = process.env.NEXT_PUBLIC_API_URL || "https://hetc-clms-api.up.railway.app/api/v1";
    return new URL(raw).origin;
  } catch {
    return "https://hetc-clms-api.up.railway.app";
  }
})();

// Synchronous pre-paint script so dark mode users never see a white flash on app open
const THEME_BOOTSTRAP_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('bpcit_theme');
    var root = document.documentElement;
    if (t === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  } catch (e) {}
})();
`;

export const metadata: Metadata = {
  title: "HETC Central Library | College Library Management System",
  description: "Digital Library Portal for Hooghly Engineering and Technology College",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HETC Library",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0F1E4D",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href={API_ORIGIN} crossOrigin="" />
        <link rel="dns-prefetch" href={API_ORIGIN} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body className={`${inter.className} overflow-x-hidden antialiased`}>
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
