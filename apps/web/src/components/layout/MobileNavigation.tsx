import { NavLink } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { mobileNav } from '../../lib/navigation.ts';
import { useSitePages } from '../../lib/sitePages.ts';

export function MobileNavigation() {
  const { isPathEnabled } = useSitePages();
  return (
    <nav
      aria-label="Bottom menu"
      className="safe-pb safe-px fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-bg/92 backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto flex w-full max-w-lg items-stretch justify-between px-2 pt-1.5">
        {mobileNav.filter((item) => isPathEnabled(item.to)).map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.to} className="min-w-0 flex-1">
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors',
                    isActive ? 'text-accent' : 'text-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon size={22} aria-hidden="true" strokeWidth={isActive ? 2.2 : 1.7} />
                    <span className="max-w-full truncate text-[11px] leading-none">{item.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
