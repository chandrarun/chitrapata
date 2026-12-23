import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';

const linkClass = 'text-accent hover:underline';

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="text-lg font-semibold text-text">{title}</h2>
      {children}
    </section>
  );
}

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
      {children}
    </a>
  );
}

export default function TermsPage() {
  return (
    <>
      <Seo title="Terms" path="/terms" />
      <div className={`${container} max-w-3xl py-12`}>
        <h1 className="font-kannada text-3xl">Terms and Conditions</h1>
        <p className="mt-2 text-xs text-muted">Last updated: 23 December 2026</p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-muted">
          <Section title="1. Acceptance of terms">
            <p>
              By accessing or using Chitrapata (the &quot;Site&quot;), you agree to these Terms and
              Conditions. If you do not agree, please do not use the Site.
            </p>
          </Section>

          <Section title="2. Use of the Site">
            <p>
              You may use the Site for personal, non-commercial purposes. You agree not to misuse the
              Site, interfere with its operation, or attempt to access it by any means other than the
              interface we provide.
            </p>
          </Section>

          <Section title="3. Content and accuracy">
            <p>
              Information on the Site is provided for general information only. While we try to keep
              it accurate and up to date, we make no guarantee that it is complete, correct, or
              current.
            </p>
          </Section>

          <Section title="4. Intellectual property">
            <p>
              Trademarks, posters, images, videos, and other materials shown on the Site belong to
              their respective owners. Nothing on the Site grants you a licence to use them.
            </p>
          </Section>

          <Section id="credits" title="5. Third-party content and attribution">
            <p>
              The Site uses data and content from third-party sources, including{' '}
              <External href="https://www.themoviedb.org/">The Movie Database (TMDB)</External>,{' '}
              <External href="https://www.wikidata.org/">Wikidata</External>,{' '}
              <External href="https://www.wikipedia.org/">Wikipedia</External>, and{' '}
              <External href="https://www.openstreetmap.org/copyright">OpenStreetMap</External>.
              Such content remains subject to the terms of its respective owners.
            </p>
            <p className="font-medium text-text">
              This product uses the TMDB API but is not endorsed or certified by TMDB.
            </p>
            <p>Map and location data © OpenStreetMap contributors.</p>
            <p>
              Embedded videos are provided by YouTube. By watching them you agree to the{' '}
              <External href="https://www.youtube.com/t/terms">YouTube Terms of Service</External>.
            </p>
          </Section>

          <Section title="6. Links to other websites">
            <p>
              The Site may contain links to third-party websites. We are not responsible for their
              content or practices.
            </p>
          </Section>

          <Section title="7. Disclaimer and limitation of liability">
            <p>
              The Site is provided &quot;as is&quot; and &quot;as available&quot; without warranties
              of any kind. To the fullest extent permitted by law, we are not liable for any loss or
              damage arising from your use of the Site.
            </p>
          </Section>

          <Section title="8. Changes to these terms">
            <p>
              We may update these Terms from time to time. Continued use of the Site after changes
              means you accept the updated Terms.
            </p>
          </Section>

          <Section title="9. Contact">
            <p>
              For questions or copyright concerns, please{' '}
              <Link to="/contact" className={linkClass}>
                contact us
              </Link>
              . See also our{' '}
              <Link to="/privacy" className={linkClass}>
                Privacy Policy
              </Link>
              .
            </p>
          </Section>
        </div>
      </div>
    </>
  );
}
