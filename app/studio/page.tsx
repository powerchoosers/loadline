import type { Metadata } from 'next';
import StudioViewer from '@/components/studio/StudioViewer';
import './studio.css';

// A shared Studio document (/studio?doc=<id>#…): viewable by anyone who has the whole link, for as long as its key lasts.
export const metadata: Metadata = {
  title: 'Shared document',
  description: 'View a document shared from Loadline Studio.',
  robots: { index: false, follow: false },
};

export default function StudioSharePage() {
  return <StudioViewer />;
}
