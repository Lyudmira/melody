import type { Metadata, Viewport } from 'next';
import { Lora } from 'next/font/google';
import AuthSessionProvider from '@/components/AuthSessionProvider';
import '@fontsource/noto-music/music-400.css';
import './globals.css';

const lora = Lora({ subsets: ['latin'], variable: '--font-lora' });

export const metadata: Metadata = {
  description: 'A continuous reading flow for learning knowledge and new languages.',
  manifest: '/manifest.json',
  metadataBase: new URL('https://melody.academy'),
  openGraph: { description: 'Follow your curiosity through knowledge and new languages, one connected idea at a time.', siteName: 'Melody', title: 'Melody — Learn in a flow', type: 'website' },
  title: { default: 'Melody — Learn in a flow', template: '%s · Melody' },
};
export const viewport: Viewport = { themeColor: '#6d5dfc' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html suppressHydrationWarning><body className={lora.variable}><AuthSessionProvider>{children}</AuthSessionProvider></body></html>;
}
