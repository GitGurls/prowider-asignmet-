import "./globals.css";
export const metadata = { title: "Prowider" };
export default function Layout({ children }) {
  return (<html lang="en"><body>
    <nav><b>Prowider</b><a href="/request-service">Request service</a><a href="/dashboard">Dashboard</a><a href="/test-tools">Test tools</a></nav>
    <main>{children}</main>
  </body></html>);
}
