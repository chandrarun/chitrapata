import { Link } from 'react-router-dom';
import { Seo } from '../components/common/Seo.tsx';
import { container } from '../lib/layout.ts';

export default function AdminPlaceholderPage() {
  return (
    <>
      <Seo title="Admin | ಚಿತ್ರಪಟ" path="/admin" />
      <div className={`${container} py-16`}>
        <p className="font-kannada text-sm text-accent">ಚಿತ್ರಪಟ</p>
        <h1 className="mt-1 font-display text-3xl font-semibold">Admin</h1>
        <p className="mt-4 max-w-xl text-muted leading-relaxed">
          Full CMS authentication arrives in a later phase. Movie editing, media tools, and agent
          controls are available now for editorial operators.
        </p>
        <ul className="mt-8 space-y-3 text-sm">
          <li>
            <Link to="/admin/movies" className="text-accent underline-offset-2 hover:underline">
              Movies Admin
            </Link>
            <span className="text-muted">
              {' '}
              — same catalogue UI; edit overview, poster, trailer, cast & crew
            </span>
          </li>
          <li>
            <Link to="/admin/media" className="text-accent underline-offset-2 hover:underline">
              Media Admin
            </Link>
            <span className="text-muted"> — add YouTube trailers, upload script PDFs</span>
          </li>
          <li>
            <Link to="/admin/agents" className="text-accent underline-offset-2 hover:underline">
              Agent Management
            </Link>
            <span className="text-muted"> — enable or disable production agents</span>
          </li>
          <li>
            <Link to="/admin/intelligence" className="text-accent underline-offset-2 hover:underline">
              Run Agents
            </Link>
            <span className="text-muted"> — start agent runs, review updates and conflicts</span>
          </li>
        </ul>
      </div>
    </>
  );
}
