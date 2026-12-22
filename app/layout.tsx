import type { Metadata, Viewport } from "next";
import { DM_Mono, DM_Sans, Instrument_Serif, Lato } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const dmMono = DM_Mono({
  variable: "--font-dm-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["300", "400", "700"],
});

export const metadata: Metadata = {
  title: "VDSA Job Tracker",
  description: "Track the jobs you save, apply to and interview for — straight from the community's WhatsApp posts.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ebe9e0",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="paper" suppressHydrationWarning className={`${dmSans.variable} ${dmMono.variable} ${instrumentSerif.variable} ${lato.variable} h-full antialiased`}>
      <body className="min-h-full bg-bg text-fg">
        {/* Apply the saved colour theme before first paint, so the page doesn't flash the default. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("vdsa-job-tracker:theme:v1");if(t)document.documentElement.dataset.theme=t}catch(e){}`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
