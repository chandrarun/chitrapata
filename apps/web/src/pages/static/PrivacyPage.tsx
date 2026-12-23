import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';

const linkClass = 'text-accent hover:underline';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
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

export default function PrivacyPage() {
  return (
    <>
      <Seo title="Privacy" path="/privacy" />
      <div className={`${container} max-w-3xl py-12`}>
        <h1 className="font-kannada text-3xl">Privacy</h1>
        <p className="mt-2 text-xs text-muted">Last updated: 23 December 2026</p>

        <div className="mt-8 space-y-10 text-sm leading-relaxed text-muted">
          <Section title="Summary">
            <p>
              Public browsing does not require an account, and Chitrapata does not use advertising or
              analytics trackers. We do not sell personal data.
            </p>
          </Section>

          <Section title="What is stored in your browser">
            <p>The site keeps a few settings in your browser&apos;s local storage:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                your language preference (for example{' '}
                <code className="text-xs">chitrapata-language</code>);
              </li>
              <li>films you mark as favourites;</li>
              <li>whether you dismissed the &quot;install app&quot; prompt;</li>
              <li>for administrators only, the login session token.</li>
            </ul>
            <p>
              As an installable web app, Chitrapata also caches pages and images on your device so it
              loads faster and works offline. You can clear all of this from your browser&apos;s site
              settings at any time.
            </p>
          </Section>

          <Section title="Hosting and server logs">
            <p>
              The website is served by{' '}
              <External href="https://www.cloudflare.com/privacypolicy/">Cloudflare</External>, the
              API runs on <External href="https://render.com/privacy">Render</External>, and the
              database and uploaded images are stored with{' '}
              <External href="https://supabase.com/privacy">Supabase</External>. These providers
              process standard technical data such as IP address, browser type, and requested pages
              to deliver and protect the service, under their own privacy policies.
            </p>
          </Section>

          <Section title="YouTube and embedded videos">
            <p>
              Chitrapata uses YouTube API Services to find trailers, songs, full movies offered by
              their rights holders, and filmmaking tutorials. Videos play in the official YouTube (or
              Vimeo) embedded player. When you play a video, the provider may collect data under its
              own policy — see the{' '}
              <External href="https://policies.google.com/privacy">Google Privacy Policy</External>{' '}
              and the{' '}
              <External href="https://www.youtube.com/t/terms">YouTube Terms of Service</External>.
              You can review or revoke access granted to apps via{' '}
              <External href="https://security.google.com/settings/security/permissions">
                Google security settings
              </External>
              ; Chitrapata itself never asks you to sign in with Google.
            </p>
            <p>
              Privacy-enhanced YouTube embeds (<code className="text-xs">youtube-nocookie.com</code>)
              may reduce some cookies before play, but do not stop YouTube collecting data once a
              video plays. Pages send a standard HTTP Referer to the player. Chitrapata does not
              download, rehost, or provide offline copies of YouTube videos, and does not scrape
              YouTube pages for tutorial discovery in production.
            </p>
          </Section>

          <Section title="Images and links to other sites">
            <p>
              Posters and photos may load directly from third-party servers such as The Movie
              Database (TMDB) and Wikimedia, and news headlines link to their original publishers.
              Those sites can see your IP address when your browser fetches their content. See{' '}
              <Link to="/terms#credits" className={linkClass}>
                Data sources and credits
              </Link>{' '}
              for the full list of sources.
            </p>
          </Section>

          <Section title="Information about people in the catalogue">
            <p>
              Profiles of actors, technicians, and other film professionals are built from public
              sources such as TMDB, Wikidata, Wikipedia, official announcements, and press coverage.
              If you are featured and want something corrected or removed, contact us.
            </p>
          </Section>

          <Section title="Contact">
            <p>
              For privacy questions, corrections, or removal requests — including about curated
              tutorial records (URL, editorial notes, review status) — use the{' '}
              <Link to="/contact" className={linkClass}>
                Contact
              </Link>{' '}
              page. We may update this policy; the date at the top shows the latest revision.
            </p>
          </Section>
        </div>
      </div>
    </>
  );
}
