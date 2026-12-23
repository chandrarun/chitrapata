import { Link } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';

export default function TermsPage() {
  return (
    <>
      <Seo title="Terms | ಚಿತ್ರಪಟ" path="/terms" />
      <div className={`${container} max-w-3xl py-12`}>
        <h1 className="font-kannada text-3xl">Terms</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted">
          <p>
            Demo or unverified content must not be treated as confirmed industry fact. Editorial
            review gates apply to agent-proposed catalogue and tutorial listings where configured.
          </p>
          <p>
            <strong className="text-text">Filmmaking Learning Hub.</strong> Chitrapata is an
            independent learning platform. Listing or embedding a tutorial does not imply endorsement
            by the creator, channel, or rights holder. Videos remain on their original platforms;
            playback uses the official embed player with standard controls, branding, and ads as
            provided by the platform. Public availability of a video does not grant permission to
            reproduce transcripts, logos, or other third-party material as Chitrapata content.
          </p>
          <p>
            Thumbnails, logos, photographs, transcripts, and copied descriptions require editorial
            review before publication. Prefer C2A-authored learning notes over pasted third-party
            text. Copyright complaints and removal requests: see{' '}
            <Link to="/contact" className="text-accent hover:underline">
              Contact
            </Link>
            .
          </p>
        </div>
      </div>
    </>
  );
}
