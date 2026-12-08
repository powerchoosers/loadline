import type { Metadata } from 'next';
import Link from 'next/link';

// An internal link to a Loadline Studio document (/studio?doc=<id>). This page holds no document: it hands the id
// to the desktop app, which opens it only for someone signed in to the same workspace.
export const metadata: Metadata = {
  title: 'Open a Studio document',
  description: 'Open a document your team shared from Loadline Studio.',
  robots: { index: false, follow: false },
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StudioLinkPage({ searchParams }: { searchParams: Promise<{ doc?: string | string[] }> }) {
  const { doc } = await searchParams;
  const id = typeof doc === 'string' && uuid.test(doc) ? doc.toLowerCase() : '';
  return (
    <div className="page-hero">
      <div className="page-hero-copy" style={{ paddingBottom: 'clamp(72px, 12vh, 120px)' }}>
        <h1>{id ? 'A Studio document was shared with you' : 'This link is incomplete'}</h1>
        <p>
          {id
            ? 'It opens in the Loadline desktop app, for people signed in to the same workspace.'
            : 'Ask the person who sent it to copy the link again from Loadline Studio.'}
        </p>
        <p style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 28 }}>
          {id && <a className="btn btn-primary" href={`com.loadline.aiapp://studio/${id}`}>Open in Loadline</a>}
          <Link className="btn btn-quiet" href="/download">Download Loadline</Link>
        </p>
      </div>
    </div>
  );
}
