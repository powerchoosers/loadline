import type { Metadata } from 'next';
import { Dancing_Script } from 'next/font/google';
import SigningClient from '@/components/signing/SigningClient';
import './sign.css';

// Used only to draw a typed signature.
const script = Dancing_Script({ subsets: ['latin', 'latin-ext'], variable: '--font-signature', display: 'swap' });

export const metadata: Metadata = {
  title: 'Sign document',
  description: 'Review and sign a document sent with Loadline.',
  robots: { index: false, follow: false },
};

export default function SignPage() {
  return (
    <div className={`sign-page ${script.variable}`}>
      <SigningClient />
    </div>
  );
}
