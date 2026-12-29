import {
  CalendarDays,
  Clapperboard,
  Ellipsis,
  FileText,
  Film,
  House,
  Images,
  Mail,
  Newspaper,
  Search,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  /** Phase 1: English label only */
  label: string;
  icon: LucideIcon;
  description?: string;
  end?: boolean;
}

export const primaryNav: NavItem[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/movies', label: 'Movies', icon: Film },
  { to: '/filmmaking', label: 'Filmmaking', icon: Clapperboard },
  { to: '/news', label: 'News', icon: Newspaper },
  { to: '/people', label: 'Gallery', icon: Images },
  { to: '/theatres', label: 'Theatres', icon: Ticket },
  { to: '/contact', label: 'Contact', icon: Mail },
];

/** Bottom bar — 5 items so labels stay readable on phones. */
export const mobileNav: NavItem[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/movies', label: 'Movies', icon: Film },
  { to: '/filmmaking', label: 'Filmmaking', icon: Clapperboard },
  { to: '/news', label: 'News', icon: Newspaper },
  { to: '/more', label: 'More', icon: Ellipsis },
];

export const homeCategoryNav: NavItem[] = [
  { to: '/movies', label: 'Movies', icon: Film, description: 'All films' },
  { to: '/filmmaking', label: 'Filmmaking', icon: Clapperboard, description: 'Learn the craft' },
  { to: '/news', label: 'News', icon: Newspaper, description: 'Latest buzz' },
  { to: '/people', label: 'Gallery', icon: Images, description: 'Stars & crew' },
  { to: '/theatres', label: 'Theatres', icon: Ticket, description: 'Cinemas nearby' },
  { to: '/contact', label: 'Contact', icon: Mail, description: 'Get in touch' },
];

export const moreLinks: NavItem[] = [
  {
    to: '/filmmaking',
    label: 'Filmmaking',
    icon: Clapperboard,
    description: 'Curated tutorials and masterclasses',
  },
  {
    to: '/scripts',
    label: 'Scripts',
    icon: FileText,
    description: 'Kannada film scripts in a PDF viewer',
  },
  {
    to: '/calendar',
    label: 'Calendar',
    icon: CalendarDays,
    description: 'Releases and cinema events',
  },
  { to: '/theatres', label: 'Theatres', icon: Ticket, description: 'Theatres across Karnataka' },
  { to: '/search', label: 'Search', icon: Search, description: 'Find films and people' },
  { to: '/contact', label: 'Contact', icon: Mail, description: 'Get in touch' },
  { to: '/privacy', label: 'Privacy', icon: ShieldCheck, description: 'How we handle data' },
];

export interface FooterSection {
  title: string;
  links: { to: string; label: string }[];
}

export const footerSections: FooterSection[] = [
  {
    title: 'Explore',
    links: [
      { to: '/movies', label: 'Movies' },
      { to: '/filmmaking', label: 'Filmmaking' },
      { to: '/news', label: 'News' },
      { to: '/people', label: 'Gallery' },
      { to: '/theatres', label: 'Theatres' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { to: '/calendar', label: 'Calendar' },
      { to: '/scripts', label: 'Scripts' },
      { to: '/search', label: 'Search' },
    ],
  },
  {
    title: 'Company',
    links: [
      { to: '/contact', label: 'Contact' },
      { to: '/privacy', label: 'Privacy' },
      { to: '/terms', label: 'Terms' },
    ],
  },
];
