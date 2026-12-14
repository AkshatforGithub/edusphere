import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import AppHeader from "@/components/AppHeader";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", weight: ["500", "600"] });

export const metadata: Metadata = {
  title: "EduSphere",
  description: "Courses, assessments and certificates",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`}>
      <body className="font-sans min-h-screen bg-paper text-ink text-[14px]">
        <AppHeader />
        {children}
      </body>
    </html>
  );
}
