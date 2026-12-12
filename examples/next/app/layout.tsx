import '@noir-ui/chart-react/styles.css';
import './demo.css';
import type { ReactNode } from 'react';

export const metadata = { title: 'React chart examples | noir-chart' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
