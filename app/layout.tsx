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
    <html lang="en" data-theme="light" className={`${anton.variable} ${archivo.variable}`} suppressHydrationWarning>
      <head>
        {/* light by default; a saved choice (theme toggle) is applied before first paint */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem("dq3-theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()` }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
