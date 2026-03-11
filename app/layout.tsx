import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hearsay — Turn your textbook into a podcast",
  description: "Upload textbook photos, skip the citations, and listen to what matters. Free, open-source, no account required.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
        <script src="https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js" async></script>
      </head>
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
