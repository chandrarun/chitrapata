import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { moreLinks } from '../lib/navigation.ts';
import { container } from '../lib/layout.ts';
import { useSitePages } from '../lib/sitePages.ts';

export default function MorePage() {
  const { t } = useTranslation();
  const { isPathEnabled } = useSitePages();
  return (
    <>
      <Seo title={`${t('nav.more')} | Chitrapata`} path="/more" />
      <div className={`${container} py-10`}>
        <h1 className="text-3xl font-semibold">{t('nav.more')}</h1>
        <ul className="mt-8 space-y-3">
          {moreLinks.filter((item) => isPathEnabled(item.to)).map((item) => (
            <li key={item.to + item.label}>
              <Link
                to={item.to}
                className="flex items-start gap-4 rounded-2xl border border-border bg-surface/50 px-4 py-4 hover:border-accent/40"
              >
                <item.icon className="mt-0.5 text-accent" size={20} />
                <span>
                  <span className="block text-lg font-medium">{item.label}</span>
                  {item.description ? (
                    <span className="mt-0.5 block text-sm text-muted">{item.description}</span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
