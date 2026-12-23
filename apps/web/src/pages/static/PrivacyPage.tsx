import { Link } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';

export default function PrivacyPage() {
  return (
    <>
      <Seo title="Privacy | ಚಿತ್ರಪಟ" path="/privacy" />
      <div className={`${container} max-w-3xl py-12`}>
        <h1 className="font-kannada text-3xl">Privacy</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted">
          <p>
            Language preference may be stored locally in the browser (for example{' '}
            <code className="text-xs">chitrapata-language</code>). Public browsing does not require
            a user account in the current product.
          </p>
          <p>
            The Filmmaking Learning Hub plays third-party videos using the official YouTube (or
            Vimeo) embedded player. When you play a tutorial, the player provider may collect data
            under its own privacy policy. Privacy-enhanced YouTube embeds (
            <code className="text-xs">youtube-nocookie.com</code>) may reduce some cookies before
            play, but do not make YouTube data collection compliant by themselves. Pages preserve a
            standard HTTP Referer for the player.
          </p>
          <p>
            Chitrapata does not download, rehost, or provide offline copies of YouTube videos. We do
            not scrape YouTube pages for tutorial discovery in production.
          </p>
          <p>
            For questions about data we store about curated tutorial records (URL, editorial notes,
            review status), contact us via the{' '}
            <Link to="/contact" className="text-accent hover:underline">
              Contact
            </Link>{' '}
            page.
          </p>
        </div>
      </div>
    </>
  );
}
