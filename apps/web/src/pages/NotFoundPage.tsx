import { Link } from 'react-router-dom';
import { Seo } from '../components/common/Seo.tsx';
import { container } from '../lib/layout.ts';

export default function NotFoundPage() {
  return (
    <>
      <Seo title="Not found | ಚಿತ್ರಪಟ" path="/404" />
      <div className={`${container} py-24 text-center`}>
        <p className="text-accent">404</p>
        <h1 className="mt-3 font-kannada text-3xl">Page not found</h1>
        <Link to="/" className="mt-8 inline-block text-accent hover:underline">
          Back home
        </Link>
      </div>
    </>
  );
}
