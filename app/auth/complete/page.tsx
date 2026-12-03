import type { Metadata } from 'next';
import AuthComplete from './AuthComplete';
import './auth-complete.css';

export const metadata: Metadata = {
  title: 'Signed in',
  description: 'Finish signing in to Loadline AI.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function AuthCompletePage() {
  return (
    <section className="ac-page" aria-labelledby="ac-title">
      <AuthComplete />
    </section>
  );
}
