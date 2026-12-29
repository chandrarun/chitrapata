import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mail } from 'lucide-react';
import { brand } from '../../lib/labels.ts';
import { footerSections } from '../../lib/navigation.ts';
import { useSitePages } from '../../lib/sitePages.ts';

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="3.8" />
      <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function YoutubeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4" aria-hidden="true">
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
      <path d="M10.5 9.5 15 12l-4.5 2.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4" aria-hidden="true">
      <path d="M4 4l16 16M20 4L4 20" />
    </svg>
  );
}

const socialLinks = [
  { href: 'https://youtube.com', label: 'YouTube', icon: <YoutubeIcon /> },
  { href: 'https://instagram.com', label: 'Instagram', icon: <InstagramIcon /> },
  { href: 'https://x.com', label: 'X', icon: <XIcon /> },
  { href: 'mailto:hello@chitrapata.example', label: 'Email', icon: <Mail size={16} aria-hidden="true" /> },
];

export function Footer() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const { isPathEnabled } = useSitePages();
  const sections = footerSections
    .map((section) => ({ ...section, links: section.links.filter((link) => isPathEnabled(link.to)) }))
    .filter((section) => section.links.length > 0);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setDone(true);
  };

  return (
    <footer className="mt-20 border-t border-border bg-surface">
      <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_1.6fr_1fr]">
          <div>
            <Link to="/" className="inline-flex items-center gap-2">
              <span className="text-2xl font-bold text-accent">{brand.latin}</span>
              <span className="font-kannada text-lg text-text">{brand.name}</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">{brand.taglineLatin}</p>
            <ul className="mt-6 flex items-center gap-2">
              {socialLinks.map((social) => (
                <li key={social.label}>
                  <a
                    href={social.href}
                    target={social.href.startsWith('http') ? '_blank' : undefined}
                    rel={social.href.startsWith('http') ? 'noreferrer' : undefined}
                    aria-label={social.label}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-muted transition-colors hover:border-accent hover:text-accent"
                  >
                    {social.icon}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 sm:gap-6">
            {sections.map((section) => (
              <nav key={section.title} aria-label={section.title}>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  {section.title}
                </h2>
                <ul className="space-y-2">
                  {section.links.map((link) => (
                    <li key={link.to + link.label}>
                      <Link to={link.to} className="text-sm text-muted transition-colors hover:text-text">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          <div>
            <h2 className="text-sm font-semibold text-text">Stay Updated</h2>
            <p className="mt-1 text-xs text-muted">Kannada cinema news & releases</p>
            <form onSubmit={onSubmit} className="mt-4 flex gap-2">
              <label className="sr-only" htmlFor="footer-email">
                Email
              </label>
              <input
                id="footer-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none placeholder:text-muted focus:border-accent"
              />
              <button type="submit" className="btn-gold px-3" aria-label="Subscribe">
                <ArrowRight size={16} />
              </button>
            </form>
            {done ? <p className="mt-2 text-xs text-accent">Thanks — you’re on the list.</p> : null}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted sm:flex-row sm:justify-between">
          <p>
            © {new Date().getFullYear()} {brand.latin}. All rights reserved.
          </p>
          <p>Made for Kannada cinema</p>
        </div>
      </div>
    </footer>
  );
}
