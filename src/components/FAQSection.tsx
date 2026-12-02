/* eslint-disable react-refresh/only-export-components -- FAQ_KEYS is imported by
   tests only (faq-keys-coverage, FAQSection.test); no production module imports it,
   so splitting the file would buy no fast-refresh benefit. Directive added when
   eslint-plugin-react-refresh 0.5.5 began flagging this pattern (#193). */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';
import { analytics } from '@/lib/analytics';
import { PrefixedLink } from '@/components/PrefixedLink';
import { useLanguagePrefix } from '@/hooks/useLanguagePrefix';
import { SOFTWARE_ID, WEBSITE_ID } from '@/config/entity';

interface FAQItem {
  key: string;
  question: string;
  answer: string;
  // Optional: link to related page
  relatedLink?: {
    text: string;
    href: string;
  };
}

// Reordered: high-intent questions first for better SEO
export const FAQ_KEYS = [
  'howToFind', // "How to check who unfollowed" - highest intent
  // The three intent pages (src/config/intent-pages.ts) are linked from here rather than from
  // the Hero (2026-09-07): same URL, so the same link equity; measured by faqExpand; and the
  // Question rides along in the FAQPage JSON-LD below. `relatedLink` on these three exists in
  // en/faq.json only — the pages are English-only, and PrefixedLink would send /ru to a 404.
  'whoDoesntFollowBack', // "Who doesn't follow me back" → /who-doesnt-follow-me-back
  'pendingSent', // "How do I see the follow requests I sent" → /instagram-pending-follow-requests
  'mutuals', // "How do I find my mutual followers" → /instagram-mutual-followers
  'withoutDownload', // NEW: "Can I check without download" - captures "no app" searches
  'privacy', // "How does it work without login" - trust + method
  'safety', // "Is it safe to use" - trust signal
  'dataIncluded', // NEW: "What data is included" - educational
  'zipFile', // "What is data download" - educational
  'htmlExport', // "Do I need to re-export as JSON" - format question, beside zipFile
  'accountSafety', // "Is account safe" - trust
  'notAffiliated', // "Is SafeUnfollow.app related to safeunfollow.com / the extension" - entity disambiguation
  'downloadTime', // NEW: "How long to receive" - practical
  'scale', // "How many accounts" - differentiator
  'free', // "Is it free" - objection handling
  'analyzeData', // NEW: "How to analyze data" - tutorial
  'shareDataSafely', // NEW: "Is it safe to upload" - trust
  'withoutPassword', // "How does it work without my password" - AI/LLM query target
  'betterThanPaid', // "Is SafeUnfollow better than paid apps" - comparison query target
  'mobileUse', // "Can I use this on iPhone/Android" - mobile query target
] as const;

export function FAQSection() {
  const { t, i18n } = useTranslation('faq');
  const langPrefix = useLanguagePrefix();
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  // Build FAQ items from translations
  const faqItems: FAQItem[] = FAQ_KEYS.map(key => {
    const relatedLinkText = t(`items.${key}.relatedLink.text`, { defaultValue: '' });
    const relatedLinkHref = t(`items.${key}.relatedLink.href`, { defaultValue: '' });

    return {
      key,
      question: t(`items.${key}.question`),
      answer: t(`items.${key}.answer`),
      relatedLink:
        relatedLinkText && relatedLinkHref
          ? { text: relatedLinkText, href: relatedLinkHref }
          : undefined,
    };
  });

  // Generate Schema.org FAQ structured data with inLanguage
  // Safe: uses our own translation strings from i18n files, not user input
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: i18n.language,
    // Joined to OrganizationSchema's nodes by id, so this block is part of the page's graph.
    // No `publisher`: the WebSite node already names it, and this file ships in the entry chunk.
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': SOFTWARE_ID },
    // The release the answers shipped in (CITATION.cff's date-released), never the build clock.
    // True for v1.7.0, which rewrote every answer. A release that leaves faq.json untouched
    // still moves it — pin a literal here if that ever becomes the common case.
    dateModified: __RELEASE_DATE__,
    mainEntity: faqItems.map(item => ({
      '@type': 'Question',
      name: item.question,
      answerCount: 1,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
        url: `https://safeunfollow.app${langPrefix}#faq-${item.key}`,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          // Safe: JSON.stringify escapes special characters, data comes from i18n not user input
          __html: JSON.stringify(faqSchema),
        }}
      />
      <section
        id="faq"
        className="py-24 md:py-40 border-t border-border"
        aria-labelledby="faq-heading"
      >
        <div className="max-w-3xl mx-auto px-4">
          <h2
            id="faq-heading"
            className="text-3xl md:text-5xl font-display font-extrabold mb-12 md:mb-24 text-center tracking-tight px-4"
          >
            {t('title')}
          </h2>
          <div className="space-y-6">
            {faqItems.map((item, index) => (
              <article
                key={item.key}
                id={`faq-${item.key}`}
                className="rounded-3xl md:rounded-4xl border border-border bg-card overflow-hidden transition-all duration-200 shadow-sm"
              >
                {/* Semantic: h3 wraps button for proper hierarchy */}
                <h3 className="text-lg md:text-2xl font-bold">
                  <button
                    id={`faq-trigger-${item.key}`}
                    onClick={() => {
                      const isOpening = openIndex !== index;
                      if (isOpening) {
                        analytics.faqExpand(index, item.question);
                      }
                      setOpenIndex(openIndex === index ? null : index);
                    }}
                    className="cursor-pointer w-full px-6 py-5 md:px-8 md:py-7 flex items-center justify-between text-start hover:bg-muted/40 transition-colors group"
                    aria-expanded={openIndex === index}
                    aria-controls={`faq-answer-${item.key}`}
                  >
                    <span className="pe-8 group-hover:text-primary-strong transition-colors leading-tight">
                      {item.question}
                    </span>
                    <div
                      className={`shrink-0 w-11 h-11 md:w-12 md:h-12 rounded-2xl flex items-center justify-center transition-all ${
                        openIndex === index
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {openIndex === index ? (
                        <ChevronUp size={20} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={20} aria-hidden="true" />
                      )}
                    </div>
                  </button>
                </h3>
                <div
                  id={`faq-answer-${item.key}`}
                  role="region"
                  aria-labelledby={`faq-trigger-${item.key}`}
                  hidden={openIndex !== index}
                  className={`transition-all duration-500 ease-in-out ${
                    openIndex === index ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'
                  }`}
                >
                  <div className="px-6 md:px-8 pb-6 md:pb-8 text-muted-foreground leading-[1.625] font-medium text-base md:text-lg">
                    <p>{item.answer}</p>
                    {item.relatedLink && (
                      <p className="mt-4 text-sm">
                        <PrefixedLink
                          to={item.relatedLink.href}
                          className="inline-flex items-center gap-0.5 text-primary-strong hover:underline"
                        >
                          {item.relatedLink.text}
                          <ChevronRight size={14} aria-hidden="true" className="rtl:rotate-180" />
                        </PrefixedLink>
                      </p>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
