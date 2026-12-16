import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RetentionIQ — Customer Retention & Revenue Intelligence",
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
      className={`${plusJakartaSans.variable} ${plusJakartaSans.className}`}
    >
      <body className="bg-[#F4F3EF] text-[#141414] antialiased">
        <Sidebar />
        <main className="min-h-screen lg:pl-[280px]">
          <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
            {children}
          </div>
        </main>
      </body>
    </html>
  );
}
