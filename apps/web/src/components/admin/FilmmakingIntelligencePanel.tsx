import { Link } from 'react-router-dom';
import { useFilmmakingDashboard } from '../../api/filmmakingHooks.ts';

/**
 * Filmmaking Learning Hub panel for admin surfaces.
 * Browser scrape discovery is disabled — curation is via Library URL submit.
 */
export function FilmmakingIntelligencePanel() {
  const dash = useFilmmakingDashboard();
  const pendingReview = dash.data?.data?.pendingReview ?? 0;

  return (
    <section className="mt-10 border-b border-border/60 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold">Filmmaking tutorials</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Automated YouTube page scraping is disabled. Submit public tutorial URLs in the Library,
            then approve in Pending review. Playback uses the official YouTube embed only.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link to="/admin/filmmaking/library" className="text-accent hover:underline">
            Submit URL →
          </Link>
          <Link to="/admin/filmmaking/pending" className="text-muted hover:text-accent">
            Review pending{pendingReview ? ` (${pendingReview})` : ''} →
          </Link>
          <Link to="/admin/filmmaking/agent" className="text-muted hover:text-accent">
            Agent (non-discovery) →
          </Link>
        </div>
      </div>
    </section>
  );
}
