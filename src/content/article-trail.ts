/**
 * The sections above an article, outermost first: `/docs/compare/vs-x` → Docs, Compare. Every
 * section is itself a page. Read by the visible breadcrumb and by the BreadcrumbList JSON-LD
 * (vite/ssg-meta-injector.ts, hence no `@/` imports), so the two cannot disagree.
 */
export function articleTrail(path: string): { name: string; path: string }[] {
  const segments = path.split('/').filter(Boolean).slice(0, -1);
  return segments.map((segment, i) => ({
    name: segment[0]!.toUpperCase() + segment.slice(1),
    path: `/${segments.slice(0, i + 1).join('/')}`,
  }));
}
