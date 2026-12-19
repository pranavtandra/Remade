import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./style.css";
import { themeScript } from "./theme";
export const metadata = { title: "Remade · Give good ideas a second life." };
export const viewport = { themeColor: "#0a0a0a" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistMono.variable} suppressHydrationWarning>
      <body className={GeistSans.className} suppressHydrationWarning>
        {/* Apply the saved theme before first paint to avoid a flash */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
