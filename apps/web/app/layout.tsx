import type { Metadata } from 'next';
import AppHeader from '../components/AppHeader';
import './globals.css';

export const metadata: Metadata = {
  title: 'RoleProof — Evidence-first opportunity reviews',
  description: 'Organize job opportunity claims, compare public sources, and see what remains unknown.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const isSharedDemo = process.env.NEXT_PUBLIC_SHARED_DEMO === 'true';
  return <html lang="en"><body><AppHeader/>{isSharedDemo && <div className="demo-banner" role="note"><span>SHARED DEMO</span><p>Reports are visible to everyone and may be deleted by anyone. Do not enter personal or confidential information.</p></div>}{children}<footer className="site-footer"><span>RoleProof · Evidence before labels</span><span>{isSharedDemo ? 'Shared demo · Do not submit sensitive data' : 'Local pilot · Synthetic demo data'}</span></footer></body></html>;
}
