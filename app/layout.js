import { Inter } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import Providers from "@/components/Providers";
import WebVitalsReporter from "@/components/WebVitalsReporter";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata = {
  title: "medbot - Smart Patient Assistant",
  description: "AI-powered healthcare chatbot for seamless doctor appointments",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <Providers>
          <LanguageProvider>
            <WebVitalsReporter />
            {children}
          </LanguageProvider>
        </Providers>
      </body>
    </html>
  );
}
