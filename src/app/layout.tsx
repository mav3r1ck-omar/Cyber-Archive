import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CYBER ARCHIVE - University Knowledge Platform",
  description: "Secure Digital Vault for University Resources and Discussion",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <main style={{ minHeight: '100vh' }}>
          {children}
        </main>
      </body>
    </html>
  );
}
