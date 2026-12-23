import { useEffect } from 'react';

import { PrefixedLink } from '@/components/PrefixedLink';
import { UploadCard } from '@/components/UploadCta';
import { articleTrail } from '@/content/article-trail';
import { relatedArticles } from '@/content/related-articles';

const LINK_CLASS =
  'font-semibold underline decoration-primary/50 underline-offset-4 hover:decoration-primary';

/** The page that explains how to get a ZIP has nothing more to say about it, so it offers a look. */
const noZipYet = (path: string) =>
  path === '/docs/instagram-export'
    ? { to: '/sample', label: 'No ZIP yet? Try it with sample data' }
    : { to: '/upload?guide=1', label: 'No ZIP yet? See how to get it' };

/** UTC, or a reader west of Greenwich would hydrate a different day than was prerendered. */
const UPDATED = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

interface ArticleLayoutProps {
  path: string;
  title: string;
  /** YYYY-MM-DD */
  lastUpdated: string;
  html: string;
}

/**
 * One docs page: where it sits, when it was updated, its text, and what to do next. The headings
 * and prose are styled by `.docs-prose` in styles.css.
 *
 * dangerouslySetInnerHTML is safe here: the HTML is built from this repository's own markdown
 * (vite/markdown.ts), and no user input reaches it.
 */
export function ArticleLayout({ path, title, lastUpdated, html }: ArticleLayoutProps) {
  const related = relatedArticles(path);

  // The prerendered <title> covers a direct visit. The footer opens these pages without a load.
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <div className="docs-page mx-auto w-full max-w-3xl py-8 md:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-sm text-muted-foreground">
        <Breadcrumb path={path} />
        <p>
          Updated <time dateTime={lastUpdated}>{UPDATED.format(new Date(lastUpdated))}</time>
        </p>
      </div>

      <article className="docs-prose" dangerouslySetInnerHTML={{ __html: html }} />

      <UploadCard
        to="/upload"
        label="Upload your export"
        text="Upload the ZIP you downloaded from Instagram. Your file never leaves your browser."
        otherwise={noZipYet(path)}
      />

      {related.length > 0 && (
        <nav aria-labelledby="related-heading" className="mt-16 border-t border-border pt-8">
          <h2 id="related-heading" className="font-display text-xl font-bold mb-4">
            Read next
          </h2>
          <ul className="space-y-3">
            {related.map(article => (
              <li key={article.path}>
                <PrefixedLink to={article.path} className={LINK_CLASS}>
                  {article.label}
                </PrefixedLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

/** The sections above this page. The page itself is the h1 right below, so it is not repeated. */
function Breadcrumb({ path }: { path: string }) {
  const trail = articleTrail(path);
  if (trail.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex items-center gap-2">
        {trail.map((section, i) => (
          <li key={section.path} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true">/</span>}
            <PrefixedLink
              to={section.path}
              className="inline-flex min-h-11 items-center font-semibold hover:text-foreground hover:underline underline-offset-4 md:min-h-0"
            >
              {section.name}
            </PrefixedLink>
          </li>
        ))}
      </ol>
    </nav>
  );
}
