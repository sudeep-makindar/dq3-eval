import type { Metadata } from 'next';
import { Anton, Archivo } from 'next/font/google';
import './globals.css';

const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--font-anton' });
const archivo = Archivo({ subsets: ['latin'], variable: '--font-archivo' });

export const metadata: Metadata = {
  title: 'DQ 3.0 Evaluation',
  description: 'Data Quest 3.0 Round 2: evaluator dashboard and live venue queues',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${anton.variable} ${archivo.variable}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
