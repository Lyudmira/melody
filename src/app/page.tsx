import type { Viewport } from 'next';
import HomePage from './HomePage';

export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#27231e' };

export default function Page() {
  return <HomePage />;
}
