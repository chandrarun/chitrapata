import type { ReactNode } from 'react';
import { Helmet } from 'react-helmet-async';
import { brand } from '../../lib/labels.ts';

const SITE_URL = 'https://chitrapata.example';

export interface SeoProps {
  title: string;
  description?: string;
  image?: string;
  path?: string;
  type?: 'website' | 'article' | 'profile';
  noIndex?: boolean;
  publishedAt?: string;
  children?: ReactNode;
}

export function Seo({
  title,
  description = brand.tagline,
  image,
  path,
  type = 'website',
  noIndex = false,
  publishedAt,
  children,
}: SeoProps) {
  const fullTitle =
    title === brand.name ? `${brand.name} | ${brand.latin}` : `${title} | ${brand.name}`;
  const canonical = path ? `${SITE_URL}${path}` : undefined;

  return (
    <Helmet prioritizeSeoTags>
      <html lang="kn" />
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {canonical ? <link rel="canonical" href={canonical} /> : null}
      {noIndex ? <meta name="robots" content="noindex, nofollow" /> : null}

      <meta property="og:site_name" content={`${brand.name} | ${brand.latin}`} />
      <meta property="og:type" content={type} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:locale" content="kn_IN" />
      {canonical ? <meta property="og:url" content={canonical} /> : null}
      {image ? <meta property="og:image" content={image} /> : null}
      {publishedAt ? <meta property="article:published_time" content={publishedAt} /> : null}

      <meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      {image ? <meta name="twitter:image" content={image} /> : null}
      {children}
    </Helmet>
  );
}
