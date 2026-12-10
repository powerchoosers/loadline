import type { Metadata } from 'next';
import BillingComplete from './BillingComplete';
import '../../auth/complete/auth-complete.css';

export const metadata: Metadata = {
  title: 'Payment',
  description: 'Return to Loadline AI after checkout.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function BillingCompletePage() {
  return (
    <section className="ac-page" aria-labelledby="ac-title">
      <BillingComplete />
    </section>
  );
}
