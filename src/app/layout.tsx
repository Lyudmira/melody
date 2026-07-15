import type { Metadata, Viewport } from 'next';
import { Lora } from 'next/font/google';
import AuthSessionProvider from '@/components/AuthSessionProvider';
import './globals.css';

const lora = Lora({ subsets: ['latin'], variable: '--font-lora' });

export const metadata: Metadata = { description: 'A private AI chat workspace', manifest: '/manifest.json', title: 'Melody' };
export const viewport: Viewport = { themeColor: '#6d5dfc' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html suppressHydrationWarning><body className={lora.variable}><AuthSessionProvider>{children}</AuthSessionProvider></body></html>;
}
