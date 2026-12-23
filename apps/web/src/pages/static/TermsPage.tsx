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
        <h1 className="font-kannada text-3xl">Terms</h1>
        <p className="mt-2 text-xs text-muted">Last updated: 23 December 2026</p>

        <div className="mt-8 space-y-10 text-sm leading-relaxed text-muted">
          <Section title="About Chitrapata">
            <p>
              Chitrapata (ಚಿತ್ರಪಟ) is an independent, non-commercial information platform about
              Kannada cinema. It is not affiliated with, endorsed by, or acting on behalf of any film
              producer, distributor, film body, or the data providers credited below. By using the
              site you agree to these terms.
            </p>
          </Section>

          <Section title="Accuracy of information">
            <p>
              Film, release, cast, theatre, and news information is compiled from public sources and
              may be incomplete, out of date, or wrong. Release dates in particular change often.
              Demo or unverified content must not be treated as confirmed industry fact. Editorial
              review gates apply to agent-proposed catalogue and tutorial listings where configured.
              Always confirm show times and bookings with the theatre or ticketing platform.
            </p>
          </Section>

          <Section id="credits" title="Data sources and credits">
            <p>Chitrapata builds its catalogue from the following sources. We are grateful to them.</p>

            <div className="rounded-xl border border-border p-4">
              <p className="font-semibold text-text">The Movie Database (TMDB)</p>
              <p className="mt-1">
                Movie metadata, posters, backdrops, cast and crew credits, and external identifiers
                are provided by{' '}
                <External href="https://www.themoviedb.org/">The Movie Database (TMDB)</External>.
              </p>
              <p className="mt-2 font-medium text-text">
                This product uses the TMDB API but is not endorsed or certified by TMDB.
              </p>
            </div>

            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-text">Wikidata</strong> — structured facts about films and
                people, available under{' '}
                <External href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</External>.{' '}
                <External href="https://www.wikidata.org/">wikidata.org</External>
              </li>
              <li>
                <strong className="text-text">Wikipedia and Wikimedia Commons</strong> — biographical
                summaries and some photographs. Text is available under{' '}
                <External href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</External>
                ; each Commons image is used under the licence shown on its{' '}
                <External href="https://commons.wikimedia.org/">Wikimedia Commons</External> file page,
                which credits its author.
              </li>
              <li>
                <strong className="text-text">OpenStreetMap</strong> — theatre and venue locations ©{' '}
                <External href="https://www.openstreetmap.org/copyright">
                  OpenStreetMap contributors
                </External>
                , available under the Open Database Licence (ODbL).
              </li>
              <li>
                <strong className="text-text">YouTube</strong> — trailers, songs, full movies offered
                by their rights holders, and filmmaking tutorials are discovered with the YouTube Data
                API and played with YouTube&apos;s official embedded player. By watching videos on
                Chitrapata you agree to the{' '}
                <External href="https://www.youtube.com/t/terms">YouTube Terms of Service</External>.
              </li>
              <li>
                <strong className="text-text">Google News and Google Search</strong> — news headlines
                come from public Google News RSS feeds and link to the original publisher; Google
                Programmable Search is used to discover candidate sources. Headlines and articles
                remain the property of their publishers.
              </li>
              <li>
                <strong className="text-text">IMDb</strong> — IMDb identifiers (received through
                TMDB) are used to link to film pages on{' '}
                <External href="https://www.imdb.com/">IMDb</External>. Chitrapata does not copy IMDb
                content and is not affiliated with IMDb.
              </li>
              <li>
                <strong className="text-text">Official and press sources</strong> — announcements from
                producers, distributors, and film bodies such as the Karnataka Film Chamber of
                Commerce (KFCC) and the Central Board of Film Certification (CBFC), and reporting by
                Kannada film publications, are used as evidence when verifying release and production
                details.
              </li>
            </ul>

            <p>
              All trademarks, logos, posters, stills, and videos belong to their respective owners
              and are shown for identification, information, and commentary. If you own content shown
              here and want it credited differently or removed, see{' '}
              <Link to="/contact" className={linkClass}>
                Contact
              </Link>
              .
            </p>
          </Section>

          <Section title="Filmmaking Learning Hub">
            <p>
              Chitrapata is an independent learning platform. Listing or embedding a tutorial does not
              imply endorsement by the creator, channel, or rights holder. Videos remain on their
              original platforms; playback uses the official embed player with standard controls,
              branding, and ads as provided by the platform. Public availability of a video does not
              grant permission to reproduce transcripts, logos, or other third-party material as
              Chitrapata content.
            </p>
            <p>
              Thumbnails, logos, photographs, transcripts, and copied descriptions require editorial
              review before publication. Prefer C2A-authored learning notes over pasted third-party
              text.
            </p>
          </Section>

          <Section title="Acceptable use">
            <p>
              Do not scrape the site or its API at high volume, attempt to access the admin area
              without permission, or use the content in ways that infringe the rights of the sources
              and owners listed above.
            </p>
          </Section>

          <Section title="Corrections, copyright complaints, and removal">
            <p>
              To report an error, a copyright concern, or request removal, email us via the{' '}
              <Link to="/contact" className={linkClass}>
                Contact
              </Link>{' '}
              page with the page link, your relationship to the work, and the change you are asking
              for. We review every request.
            </p>
          </Section>

          <Section title="No warranty">
            <p>
              The site is provided &quot;as is&quot;, without warranties of any kind. To the extent
              permitted by law, Chitrapata is not liable for losses arising from use of, or reliance
              on, information on the site. We may change these terms; the date at the top shows the
              latest revision. See also our{' '}
              <Link to="/privacy" className={linkClass}>
                Privacy
              </Link>{' '}
              policy.
            </p>
          </Section>
        </div>
      </div>
    </>
  );
}
