import { NavLink } from 'react-router-dom';
import { cn } from '../../../lib/cn.ts';

const links = [
  { to: '/admin/filmmaking', label: 'Dashboard', end: true },
  { to: '/admin/filmmaking/agent', label: 'Run Agent' },
  { to: '/admin/filmmaking/pending', label: 'Pending' },
  { to: '/admin/filmmaking/library', label: 'Library' },
  { to: '/admin/filmmaking/departments', label: 'Departments' },
  { to: '/admin/filmmaking/topics', label: 'Topics' },
  { to: '/admin/filmmaking/sources', label: 'Sources' },
] as const;

export function FilmmakingAdminNav() {
  return (
    <nav aria-label="Filmmaking admin" className="mb-8 overflow-x-auto scrollbar-hide">
      <ul className="flex gap-1 border-b border-border pb-px">
        {links.map((link) => (
          <li key={link.to} className="shrink-0">
            <NavLink
              to={link.to}
              end={'end' in link ? link.end : false}
              className={({ isActive }) =>
                cn(
                  'inline-flex border-b-2 px-3 py-2 text-sm transition',
                  isActive
                    ? 'border-accent font-semibold text-accent'
                    : 'border-transparent text-muted hover:text-text',
                )
              }
            >
              {link.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
