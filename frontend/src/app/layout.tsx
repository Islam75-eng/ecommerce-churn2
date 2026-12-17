import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SidebarShell } from "@/components/Sidebar";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RetentionIQ — Revenue & Churn AI",
  description:
    "E-commerce 90-day churn prediction, CLV forecasting, SHAP explainability, and What-If retention simulation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${plusJakartaSans.variable} ${plusJakartaSans.className}`}
    >
      <body className="bg-[#090A0D] text-[#F5F7FA] antialiased">
        <SidebarShell>{children}</SidebarShell>
      </body>
    </html>
  );
}
