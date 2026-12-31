import type { Metadata } from 'next';
import Link from 'next/link';
import AppHeader, { Navigation } from '../components/AppHeader';
import '@fontsource/baskervville/latin-400.css';
import '@fontsource/pt-sans/400.css';
import '@fontsource/pt-sans/700.css';
import '@fontsource/source-code-pro/latin-400.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'RoleProof — The Evidence Desk',
  description:
    'Compare job listings, recruiter messages and offer details. Trace each finding to the evidence and prepare questions to ask.',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppHeader />
        {process.env.NEXT_PUBLIC_SHARED_DEMO === 'true' && (
          <div className="warning" role="note">
            Shared demo. Anyone can read, edit or delete reports. Use fictional details only.
          </div>
        )}
        {children}
        <footer className="site-footer">
          <div className="wrap between">
            <div>
              <Link href="/">RoleProof — The Evidence Desk</Link>
              <p>Evidence for your next conversation.</p>
            </div>
            <Navigation />
          </div>
        </footer>
      </body>
    </html>
  );
}
