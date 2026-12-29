import type { Metadata } from "next";
import Registry from "@/components/registry";
import "./globals.css";

export const metadata: Metadata = {
  title: "Student Registry",
  description: "A desktop-friendly workspace for your school's student records.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Registry>{children}</Registry></body></html>;
}
