import type { ReactNode } from 'react';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-text">{title}</h2>
      {children}
    </section>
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
              third-party analytics trackers. We do not sell personal data.
            </p>
          </Section>

          <Section title="Usage statistics">
            <p>
              To understand which parts of the site are useful, Chitrapata records anonymous usage
              statistics on its own servers: the pages you open, how long they stay on screen, the
              site you came from, your device type, browser, and site language. These are linked
              only to a random identifier created in your browser — not to your name, account, or IP
              address — and are not shared with anyone. Records are deleted after about 13 months.
            </p>
            <p>
              If your browser sends a Do Not Track or Global Privacy Control signal, no statistics
              are recorded. Clearing your browser&apos;s site data also resets the identifier.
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
              <li>a random identifier used only for the anonymous usage statistics above;</li>
              <li>for administrators only, the login session token.</li>
            </ul>
            <p>
              As an installable web app, Chitrapata also caches pages and images on your device so it
              loads faster and works offline. You can clear all of this from your browser&apos;s site
              settings at any time.
            </p>
          </Section>

          <Section title="YouTube and embedded videos">
            <p>
              Chitrapata uses YouTube API Services to find trailers, songs, full movies offered by
              their rights holders, and filmmaking tutorials. Videos play in the official YouTube (or
              Vimeo) embedded player. When you play a video, the provider may collect data under its
              own policy, including the Google Privacy Policy and the YouTube Terms of Service.
              Chitrapata itself never asks you to sign in with Google.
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
              Those sites can see your IP address when your browser fetches their content. See the
              Terms page for the sources we credit.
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
              tutorial records (URL, editorial notes, review status) — use the Contact page. We may
              update this policy; the date at the top shows the latest revision.
            </p>
          </Section>
        </div>
      </div>
    </>
  );
}
