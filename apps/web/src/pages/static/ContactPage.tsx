import { Link } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';

export default function ContactPage() {
  return (
    <>
      <Seo title="Contact | Chitrapata" path="/contact" />
      <div className={`${container} max-w-3xl py-12`}>
        <h1 className="text-3xl font-semibold">Contact</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted">
          <p>
            Editorial and general enquiries:{' '}
            <a href="mailto:editorial@chitrapata.local" className="text-accent hover:underline">
              editorial@chitrapata.local
            </a>{' '}
            (replace with production address before launch).
          </p>
          <p>
            <strong className="text-text">Corrections, copyright complaints, and removal requests</strong>{' '}
            for Filmmaking Learning Hub tutorials: email the address above with the video URL or page
            link, your relationship to the work, and the requested change. Admins can archive entries
            and record removal requests in Filmmaking admin without bulk-deleting historical rows.
          </p>
          <p>
            See also{' '}
            <Link to="/terms" className="text-accent hover:underline">
              Terms
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="text-accent hover:underline">
              Privacy
            </Link>
            .
          </p>
        </div>
      </div>
    </>
  );
}
