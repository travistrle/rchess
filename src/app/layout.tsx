import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RChess - play chess online, no sign-up",
  description:
    "A lichess-style chess app. Play a friend on the same device or challenge Stockfish. No account needed.",
};

export const viewport: Viewport = {
  themeColor: "#161512",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
