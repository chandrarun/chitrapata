import { Link, useSearchParams } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';
import IntelligenceCenterPage from './IntelligenceCenterPage.tsx';
import AgentManagementPage from './AgentManagementPage.tsx';

const TABS = [
  { id: 'run', label: 'Run & review' },
  { id: 'settings', label: 'On / off settings' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default function AgenticPage() {
  const [params, setParams] = useSearchParams();
  const tab: TabId = params.get('tab') === 'settings' ? 'settings' : 'run';

  const selectTab = (next: TabId) => {
    const p = new URLSearchParams(params);
    if (next === 'run') p.delete('tab');
    else p.set('tab', next);
    setParams(p);
  };

  return (
    <>
      <Seo title="Agentic | ಚಿತ್ರಪಟ" path="/admin/agentic" noIndex />
      <div className={`${container} pt-10`}>
        <header className="border-b border-border/60">
          <p className="text-xs uppercase tracking-wider text-muted">
            <Link to="/admin" className="hover:text-accent">
              Admin
            </Link>{' '}
            · Agentic
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight md:text-4xl">
            Agentic
          </h1>
          <p className="mt-2 max-w-2xl text-muted">
            Agents that keep the catalogue up to date. New movies and changes they find stay
            pending until you approve them.
          </p>
          <nav className="mt-6 flex gap-1" aria-label="Agentic sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={
                  tab === t.id
                    ? '-mb-px border-b-2 border-accent px-4 py-2.5 text-sm font-medium text-accent'
                    : '-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm text-muted transition hover:text-text'
                }
              >
                {t.label}
              </button>
            ))}
          </nav>
        </header>
      </div>
      <div className="pt-8">
        {tab === 'settings' ? <AgentManagementPage embedded /> : <IntelligenceCenterPage embedded />}
      </div>
    </>
  );
}
