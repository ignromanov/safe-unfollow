import { INTENT_PAGES } from '@/config/intent-pages';

/** What a link to each article says. The landing pages keep their own headings. */
const LABELS: Record<string, string> = {
  '/docs/user-guide': 'How to use SafeUnfollow',
  '/docs/faq': 'Frequently asked questions',
  '/docs/instagram-export': 'How to download your Instagram data',
  '/docs/is-it-safe': 'Is an unfollowers tracker safe?',
  '/docs/troubleshooting': 'What to do when an upload fails',
  '/docs/privacy': 'What happens to your data',
  '/docs/accessibility': 'Accessibility features',
  '/docs/tech-spec': 'How SafeUnfollow works inside',
  '/docs/roadmap': 'What is planned next',
  '/docs/compare': 'Unfollow trackers compared',
  '/docs/compare/vs-followsback': 'SafeUnfollow vs followsback.com',
  '/docs/compare/vs-followers-app': 'SafeUnfollow vs Followers App',
  '/docs/compare/vs-unfollowgram': 'SafeUnfollow vs Unfollowgram',
  ...Object.fromEntries(INTENT_PAGES.map(page => [`/${page.slug}`, page.h1])),
};

/**
 * What to read after each docs page. Chosen by hand: the next question a reader of that page has,
 * with a lean towards the pages Google had not crawled by 2026-12-22 (is-it-safe, tech-spec,
 * compare). `/docs` itself has no entry because its text links every article.
 */
const RELATED: Record<string, readonly string[]> = {
  '/docs/user-guide': [
    '/docs/instagram-export',
    '/docs/troubleshooting',
    '/who-doesnt-follow-me-back',
  ],
  '/docs/faq': ['/docs/is-it-safe', '/docs/user-guide', '/docs/compare'],
  '/docs/instagram-export': [
    '/docs/troubleshooting',
    '/docs/is-it-safe',
    '/who-doesnt-follow-me-back',
  ],
  '/docs/is-it-safe': ['/docs/privacy', '/docs/tech-spec', '/docs/compare'],
  '/docs/troubleshooting': ['/docs/instagram-export', '/docs/user-guide', '/docs/faq'],
  '/docs/privacy': ['/docs/is-it-safe', '/docs/tech-spec', '/docs/faq'],
  '/docs/accessibility': ['/docs/user-guide', '/docs/faq'],
  '/docs/tech-spec': ['/docs/privacy', '/docs/is-it-safe', '/docs/roadmap'],
  '/docs/roadmap': ['/docs/user-guide', '/docs/tech-spec', '/docs/accessibility'],
  '/docs/compare': [
    '/docs/compare/vs-followsback',
    '/docs/compare/vs-followers-app',
    '/docs/compare/vs-unfollowgram',
  ],
  '/docs/compare/vs-followsback': ['/docs/compare', '/docs/is-it-safe', '/docs/instagram-export'],
  '/docs/compare/vs-followers-app': ['/docs/is-it-safe', '/docs/compare', '/docs/instagram-export'],
  '/docs/compare/vs-unfollowgram': ['/docs/compare', '/docs/is-it-safe', '/docs/instagram-export'],
};

export function relatedArticles(path: string): { path: string; label: string }[] {
  return (RELATED[path] ?? []).map(to => ({ path: to, label: LABELS[to]! }));
}
