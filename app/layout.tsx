import {GeistMono} from "geist/font/mono"
import { GeistSans } from "geist/font/sans";
import "./style.css";
import { themeScript } from "./theme";
export const metadata = { title: "Remade · Give good ideas a second life." };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistMono.variable} suppressHydrationWarning>
      <body className={GeistSans.className} suppressHydrationWarning>
        {/* Apply the saved or system theme before first paint to avoid a light flash */}
        <script dangerouslySetInnerHTML={{__html:themeScript}}/>
        {children}
      </body>
    </html>
  );
}
