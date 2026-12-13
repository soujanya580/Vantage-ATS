import type { Metadata } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { Toaster } from 'sonner';
import { ConvexClientWrapper } from '@/src/lib/convexClient';
import './globals.css';

export const dynamic = 'force-dynamic';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Vantage ATS',
  description:
    'Real-data candidate verification, GitHub & LinkedIn cross-referencing, and TSIT role matching platform.',
  openGraph: {
    title: 'Vantage ATS',
    description:
      'Real-data candidate verification, GitHub & LinkedIn cross-referencing, and TSIT role matching platform.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
        <ConvexClientWrapper>
          {children}
          <Toaster richColors theme="dark" position="bottom-right" />
        </ConvexClientWrapper>
      </body>
    </html>
  );
}
