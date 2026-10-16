import type { Metadata } from 'next';
import AppHeader from '../components/AppHeader';
import './globals.css';

export const metadata: Metadata = {
  title: 'RoleProof — Evidence-first opportunity reviews',
  description: 'Organize job opportunity claims, compare public sources, and see what remains unknown.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AppHeader/>{children}<footer className="site-footer"><span>RoleProof · Evidence before labels</span><span>Local pilot · Synthetic demo data</span></footer></body></html>;
}
