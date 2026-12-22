/** What `vite/markdown.ts` turns an article's `.md` file into. */
declare module '*.md' {
  export interface DocFrontMatter {
    title: string;
    description: string;
    permalink: string;
    /** YYYY-MM-DD as written, never a Date. */
    last_updated: string;
    faq_schema?: 'faq-schema' | 'faq-page-schema';
  }

  const doc: { html: string; attributes: DocFrontMatter };
  export default doc;
}
