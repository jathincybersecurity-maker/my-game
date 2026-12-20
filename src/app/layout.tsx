import type { Metadata, Viewport } from "next";
import "@fontsource-variable/rubik/wght-italic.css";
import "@fontsource-variable/caveat/wght.css";
import "@fontsource-variable/lexend/wght.css";
import "./globals.css";
import { Ribbons } from "@/components/Backdrop";
import { Motion } from "@/components/Motion";
import { SoundUnlock } from "@/components/ui";

export const metadata: Metadata = {
  title: { default: "Memory Flash: AI Brain Battle", template: "%s | Memory Flash" },
  description: "A ten-minute live memory battle for up to 200 players. Join with a room code, no sign-up.",
};
export const viewport: Viewport = { themeColor: "#fff6f0", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Ribbons />
        <SoundUnlock />
        <Motion>{children}</Motion>
      </body>
    </html>
  );
}
