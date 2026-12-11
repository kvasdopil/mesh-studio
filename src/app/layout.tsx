import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mesh Studio",
  description: "Pose and animate a 2D baker character in the browser.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
