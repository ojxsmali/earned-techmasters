import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EARNED · Team Techmasters",
  description: "Pay for skill, not luck. EARNED holds marketplace fees in escrow and pays creators only for the part of their record that looks like skill.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
