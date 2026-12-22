/** What `vite/markdown.ts` turns an article's `.md` file into. */
declare module '*.md' {
  export interface DocFrontMatter {
    title: string;
    description: string;
    /** YYYY-MM-DD as written, never a Date. */
    last_updated: string;
    /** A JSON-LD file, relative to `docs/`. */
    faq_schema?: string;
  }

  const doc: { html: string; attributes: DocFrontMatter };
  export default doc;
}
