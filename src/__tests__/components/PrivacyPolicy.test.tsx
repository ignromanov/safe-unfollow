import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import commonEN from '@/locales/en/common.json';
import { RESCUE_PLAN_BANNER_ENABLED } from '@/config/feature-flags';
import { exportFilename } from '@/lib/export/filename';
import { REPORT_SITE_URL } from '@/lib/export/report-markup';
import { GA4_MEASUREMENT_ID } from '@/lib/ga4-loader';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(commonEN));

import { PrivacyPolicy } from '@/components/PrivacyPolicy';

describe('PrivacyPolicy Component', () => {
  const mockOnBack = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render without crashing', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByRole('article')).toBeInTheDocument();
    });

    it('should render the main heading', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(
        screen.getByRole('heading', { level: 1, name: /privacy policy/i })
      ).toBeInTheDocument();
    });

    it('should render the last updated date', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/last updated: january 5, 2027/i)).toBeInTheDocument();
    });
  });

  describe('privacy policy content', () => {
    // Covers `filter-hints-hidden` and `locale-hint-dismissed` (velum-cdpo, 2026-12-12).
    it('should say that hidden hints and notices are stored in the browser', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(
        screen.getByText(/the filters you selected, and hints or notices you have hidden/i)
      ).toBeInTheDocument();
    });

    // guide_close (velum-cdpo, 2026-12-23).
    it('should name the time on the export guide and the way it is closed', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(
        screen.getByText(
          /how long you stay on the results, and roughly how long the export guide stays open \(a range such as “10–29 seconds”\) and how you close it\./i
        )
      ).toBeInTheDocument();
    });

    // `ready_made` on filter_step (velum-cdpo, 2026-12-26).
    it('should name ready-made lists where it lists what is counted', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      const text = container.textContent?.replace(/\s+/g, ' ');

      expect(text).toContain(
        'which screens, buttons, filters, ready-made lists, badges and sort orders you use'
      );
      expect(text).toContain('how many a filter or a ready-made list shows');
    });

    it('should name the incomplete-list verdict and the presses on its notice', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      const text = container.textContent?.replace(/\s+/g, ' ');

      expect(text).toContain('Your export, as numbers and a few fixed labels:');
      expect(text).toContain(
        'Also whether your followers or following list looks incomplete and, if we show you a notice about it, what you press there. Never the accounts or dates behind that.'
      );
    });

    it('should render the TL;DR summary section', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/TL;DR — Privacy Summary/i)).toBeInTheDocument();
      expect(screen.getByText(/100% Local Processing/i)).toBeInTheDocument();
      expect(screen.getByText(/No Account Required/i)).toBeInTheDocument();
      expect(screen.getByText(/Optional Analytics/i)).toBeInTheDocument();
      expect(screen.getByText(/Ads Keep This Free/i)).toBeInTheDocument();
    });

    // The app serves AdSense units (see components/ads/AdSlot). Shipping ads
    // without this disclosure would make the policy false, so it is a test and
    // not a convention.
    it('should disclose advertising and that ads cannot use Instagram data', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/5\.4 Advertising \(Google AdSense\)/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Ads are never targeted using your Instagram data/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/consent management platform/i)).toBeInTheDocument();
    });

    // The ad-blocking recovery message has been live since 2026-12-02 and lives in the AdSense
    // console, so no code change would ever remind anyone that the page must name it.
    it('should disclose the ad-blocker check and who it needs consent from', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      const text = (container.textContent ?? '').replace(/\s+/g, ' ');

      expect(text).toMatch(/also checks whether an ad blocker is stopping the ads on this site/);
      expect(text).toMatch(
        /in the EEA, UK and Switzerland this check runs only if you have given consent/
      );
    });

    // Export-derived numbers do reach our analytics while a checkout starts (`row_count`), so
    // the promise is about the export, never about "Instagram data" (velum-cdpo, 2026-12-15).
    it('should promise that the export, not "data", stays put during a payment', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      const text = (container.textContent ?? '').replace(/\s+/g, ' ');

      expect(text).toMatch(/Your Instagram export is not sent anywhere during this/);
      expect(text).not.toMatch(/Your Instagram data is not sent anywhere/);
    });

    it('should list what the browser keeps about the loaded export and the current tab', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      const text = (container.textContent ?? '').replace(/\s+/g, ' ');

      expect(text).toMatch(/The export you loaded: its file name, size and account count/);
      expect(text).toMatch(/Until you close the tab \(session storage\): the campaign/);
    });

    // Google's Auto ads have served since 2026-08-18 and follow the reader off
    // the routes that declare an `<ins>`, because `adsbygoogle.js` is injected
    // once and survives client-side navigation (lib/ads/loader.ts). §5.4 used
    // to say there were no units on the upload screen; literally true of what
    // we declare, false about what the reader sees, and the database held
    // `/upload#google_vignette` while it said so. The claim is therefore about
    // the mechanism — what we place versus what Google places — because an
    // inventory sentence goes stale the next time somebody opens a console we
    // do not own.
    it('should say Google places ads we do not choose, rather than listing where ads appear', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/placements of its own choosing/i)).toBeInTheDocument();
      expect(
        screen.getByText(/We do not select those and cannot list them here/i)
      ).toBeInTheDocument();
      expect(screen.queryByText(/there are none on the upload\s+screen/i)).not.toBeInTheDocument();
    });

    // The one absolute left in §5.4, and it is narrower than it reads: nothing
    // starts the ad script on /sample (lib/ads/loader.ts is the only injector and refuses
    // there), but nothing unloads it either, so a reader arriving from
    // /results in the same visit carries a live script onto that page. The
    // sentence must survive a reader who checks it by pressing Back.
    it('should qualify the sample-page promise instead of stating it absolutely', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(
        screen.getByText(/never start Google's ad script on the sample-data page/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/can follow you to any screen/i)).toBeInTheDocument();
    });

    // Pro Export sends the buyer to a payment processor and calls its license
    // API from the browser (see lib/export/license.ts). §5.2 had no guard while
    // §5.3 and §5.4 did, which is how the whole section could be rewritten from
    // one processor to another with the suite staying green. The two facts
    // pinned here are the ones a reader cannot verify for themselves: which
    // company receives the payment, and which host receives the license key.
    it('should name the payment processor and the license host it contacts', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/5\.2 Payments \(Dodo Payments\)/i)).toBeInTheDocument();
      expect(screen.getByText(/live\.dodopayments\.com/i)).toBeInTheDocument();
    });

    // The return URL carries the buyer's email address. We strip it on the
    // first render, but it is in the request our host logs before any of our
    // code runs — a limit we cannot engineer away and therefore must state.
    it('should disclose that the checkout return URL carries the buyer email', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/email address you used at checkout/i)).toBeInTheDocument();
      expect(screen.getByText(/hosting provider's short-term request log/i)).toBeInTheDocument();
    });

    // §5.5 used to say the upload screen carried a partner block and the
    // results screen carried tool suggestions. The second went dark on
    // 2026-08-06 (RESCUE_PLAN_BANNER_ENABLED) and the first was replaced by an
    // ad unit on 2026-10-21 (PR #284), and this test kept passing through both
    // because it pinned the wording, not the fact. What it pins now is the
    // promise that survives any future link: the timing one, which is what
    // makes a paid link compatible with this product's promise at all. Whether
    // the page says a link is shown is bound to the code in the block below.
    it('should keep the affiliate section and the promise that binds any future link', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/5\.5 Affiliate Links/i)).toBeInTheDocument();
      expect(
        screen.getByText(/nothing will be\s+sent to the partner until you click it/i)
      ).toBeInTheDocument();
    });

    // The results screen carries a Tally feedback link (see
    // lib/feedback/tally.ts). Two claims matter here: the timing one — same
    // shape as the AdSense and affiliate disclosures above, nothing reaches
    // Tally until the form is opened — and the Turnstile one, because a
    // processor that receives an identifier (the opener's IP) is named or it
    // is not.
    it('should disclose the Tally feedback form and Turnstile bot-check processing', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/5\.6 Feedback Form \(Tally\)/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Nothing reaches Tally until the form is opened/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/Cloudflare Turnstile/i)).toBeInTheDocument();
      expect(screen.getByText(/processes the opener's IP address/i)).toBeInTheDocument();
    });

    it('should disclose Google Analytics 4 with the live measurement id and opt-out guarantee', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(
        screen.getByText(/5\.7 Audience Measurement \(Google Analytics 4\)/i)
      ).toBeInTheDocument();
      expect(screen.getByText(GA4_MEASUREMENT_ID)).toBeInTheDocument();
      expect(
        screen.getByText(
          /never receives any custom\s+events or measurements from your Instagram export/i
        )
      ).toBeInTheDocument();
    });

    // A downloaded export leaves the browser's sandbox, so "Clear Data" and the
    // §4.1 protections stop at it — the HTML report made that the common case,
    // being offered first and readable anywhere. The two facts the page states
    // about the file are bound to the code that decides them: the link tag
    // (lumen-cro may strike or rename it; the page must follow) and the name.
    it('should say an exported file outlives Clear Data and state what the code puts in it', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByRole('heading', { name: /4\.4 Files You Export/ })).toBeInTheDocument();
      expect(screen.getByText(/clearing this site's data does not delete it/i)).toBeInTheDocument();
      expect(screen.getByText(/stay on your device until you delete them/i)).toBeInTheDocument();

      const policyTag = (container.textContent ?? '').match(/\bfrom=([a-z0-9-]+)/)?.[1] ?? null;
      expect(policyTag).toBe(new URL(REPORT_SITE_URL).searchParams.get('from'));

      expect(
        screen.getByText(/Its name carries the download date, never your Instagram/i)
      ).toBeInTheDocument();
      expect(exportFilename('html', { sample: false, now: new Date(2026, 9, 25) })).toBe(
        'safeunfollow-2026-10-25.html'
      );
    });

    it('should render all main sections', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/1\. Data We Process Locally/i)).toBeInTheDocument();
      expect(screen.getByText(/2\. Data We Collect/i)).toBeInTheDocument();
      expect(screen.getByText(/3\. Data We Do NOT Collect/i)).toBeInTheDocument();
      expect(screen.getByText(/4\. How Your Data is Protected/i)).toBeInTheDocument();
      expect(screen.getByText(/5\. Third-Party Services/i)).toBeInTheDocument();
      expect(screen.getByText(/6\. Children's Privacy/i)).toBeInTheDocument();
      expect(screen.getByText(/7\. Your Rights/i)).toBeInTheDocument();
      expect(screen.getByText(/8\. Changes to This Policy/i)).toBeInTheDocument();
      expect(screen.getByText(/9\. Contact Us/i)).toBeInTheDocument();
    });

    it('should render the Privacy by Design trust badge', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/Privacy by Design/i)).toBeInTheDocument();
      expect(
        screen.getByText(/We built SafeUnfollow\.app with privacy as the foundation/i)
      ).toBeInTheDocument();
    });

    it('should render the contact email', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      const emailLink = screen.getByRole('link', { name: /privacy@safeunfollow\.app/i });
      expect(emailLink).toBeInTheDocument();
      expect(emailLink).toHaveAttribute('href', 'mailto:privacy@safeunfollow.app');
    });

    it('should render the GitHub link', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      const githubLink = screen.getByRole('link', { name: /github/i });
      expect(githubLink).toBeInTheDocument();
      expect(githubLink).toHaveAttribute('href', 'https://github.com/ignromanov/safe-unfollow');
      expect(githubLink).toHaveAttribute('target', '_blank');
      expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('should render the Cloudflare privacy policy link', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      const hostLink = screen.getByRole('link', { name: /cloudflare's privacy policy/i });
      expect(hostLink).toBeInTheDocument();
      expect(hostLink).toHaveAttribute('href', 'https://www.cloudflare.com/privacypolicy/');
      expect(hostLink).toHaveAttribute('target', '_blank');
    });

    // Umami moved off Vercel/Supabase onto a VM we rent from OVHcloud, so the
    // policy gained a recipient and lost "There is no backend database" — both
    // halves of that change are pinned here, or the old sentence can come back.
    it('should name OVHcloud as the analytics host and not deny a database', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);

      const ovhLink = screen.getByRole('link', { name: /ovhcloud's privacy policy/i });
      expect(ovhLink).toHaveAttribute(
        'href',
        'https://www.ovhcloud.com/en-ca/terms-and-conditions/privacy-policy/'
      );
      expect(ovhLink).toHaveAttribute('target', '_blank');
      expect(container.textContent).not.toMatch(/no backend\s+database/i);
    });

    // Umami keys a session on a hash of IP, UA and a monthly salt, so a month of
    // visits links together: pseudonymous, not anonymous (velum-cdpo, 2026-10-29).
    it('should not call the analytics anonymized', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(container.textContent).not.toMatch(/anonymi[sz]ed/i);
      expect(
        screen.getByText(/They never store your IP address or anything that names you/i)
      ).toBeInTheDocument();
    });
  });

  // A published inventory and the code it describes belong in one gate. §5.4
  // said "two of those ad units are ours, and both sit on the results screen"
  // and §5.5 said the upload screen carried a partner block; PR #284 made both
  // false in one commit and every assertion above stayed green, because each
  // pinned a sentence rather than the thing the sentence counts. These read the
  // count and the placements from the JSX that ships, so the page and the code
  // now fail together — in either direction, including a link coming back.
  describe('what the page says we place, against what the code renders', () => {
    const SRC = join(process.cwd(), 'src');

    function sourceFiles(dir: string): string[] {
      return readdirSync(dir).flatMap(entry => {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) return entry === '__tests__' ? [] : sourceFiles(full);
        return full.endsWith('.tsx') ? [full] : [];
      });
    }

    const sources = sourceFiles(SRC).map(path => readFileSync(path, 'utf-8'));
    const rendersAnywhere = (tag: string): boolean =>
      sources.some(text => new RegExp(`<${tag}\\b`).test(text));

    function pageText(): string {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      return (container.textContent ?? '').replace(/\s+/g, ' ');
    }

    const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

    it('reads the source tree it is checking', () => {
      // Guards the guard: an empty file list would make every count below zero
      // and every "renders" false, which is a page claiming nothing, passing.
      expect(sources.length).toBeGreaterThan(50);
      expect(rendersAnywhere('AdSlot')).toBe(true);
    });

    it('states the number of ad units we declare', () => {
      const declared = sources.reduce(
        (sum, text) => sum + (text.match(/<AdSlot\b/g) ?? []).length,
        0
      );

      expect(
        pageText(),
        `${declared} <AdSlot> elements ship; §5.4 must say how many of the ad units are ours`
      ).toContain(`${NUMBER_WORDS[declared]} of those ad units are ours`);
    });

    // The results screen has no unit, so the count above cannot see that it still starts
    // the script. The sentence and the call are one fact: neither may ship alone.
    it('says we start the ad script on results exactly when a component does', () => {
      const starts = sourceFiles(join(SRC, 'components')).some(path =>
        /\buseAutoAds\(/.test(readFileSync(path, 'utf-8'))
      );

      expect(/we start Google's ad script there once your list is shown/.test(pageText())).toBe(
        starts
      );
      expect(starts).toBe(true);
    });

    it('names the upload screen as carrying our unit exactly when UploadZone renders one', () => {
      const uploadZone = readFileSync(join(SRC, 'components', 'UploadZone.tsx'), 'utf-8');
      const ships = /<UploadAdSlot\b/.test(uploadZone);

      expect(/one on the upload screen/i.test(pageText())).toBe(ships);
    });

    it('says no affiliate link is shown exactly when none is rendered', () => {
      const affiliateShown = rendersAnywhere('UploadAffiliateBlock') || RESCUE_PLAN_BANNER_ENABLED;

      expect(/currently shows no affiliate links/i.test(pageText())).toBe(!affiliateShown);
      expect(/partner (?:block|link) on the\s+upload screen/i.test(pageText())).toBe(
        rendersAnywhere('UploadAffiliateBlock')
      );
    });
  });

  // The duplicate 5.3 (External Links / Advertising) survived because nothing
  // parsed the headings and checked them against the "see section 5.x"
  // cross-references scattered through the rest of the document. These two
  // tests make that invariant visible instead of relying on someone noticing.
  describe('section 5 numbering', () => {
    it('should have unique, contiguous 5.x subsection numbers starting at 5.1', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);

      const h3Headings = Array.from(container.querySelectorAll('h3'));
      const numbers = h3Headings
        .map(heading => heading.textContent?.match(/^5\.(\d+)\s/)?.[1])
        .filter((n): n is string => n !== undefined)
        .map(Number);

      expect(numbers.length).toBeGreaterThan(0);

      const uniqueNumbers = new Set(numbers);
      expect(uniqueNumbers.size).toBe(numbers.length);

      const sorted = [...uniqueNumbers].sort((a, b) => a - b);
      expect(sorted).toEqual(Array.from({ length: sorted.length }, (_, i) => i + 1));
    });

    it('should only cross-reference 5.x subsection numbers that exist as headings', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);

      const h3Headings = Array.from(container.querySelectorAll('h3'));
      const headingNumbers = new Set(
        h3Headings
          .map(heading => heading.textContent?.match(/^5\.(\d+)\s/)?.[1])
          .filter((n): n is string => n !== undefined)
          .map(Number)
      );

      const bodyText = container.textContent ?? '';
      const references = [...bodyText.matchAll(/section 5\.(\d+)/g)].map(m => Number(m[1]));

      expect(references.length).toBeGreaterThan(0);
      for (const reference of references) {
        expect(headingNumbers.has(reference)).toBe(true);
      }
    });
  });

  // v1.8 · Pro passes (velum-cdpo, В5 + В2, impl/07d-b5-texts-velum.md). Each promise
  // the policy makes about Pro is pinned here, so a later edit that drops one goes red.
  describe('Pro disclosures (v1.8)', () => {
    it('lists analytics by class, and names what Pro sends and never sends', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByText(/a test fails if anything else is added/i)).toBeInTheDocument();
      expect(screen.getByText(/never\s+the text you type/i)).toBeInTheDocument();
      expect(
        screen.getByText(
          /license key, activation id, purchase date and email address are never sent to\s+analytics/i
        )
      ).toBeInTheDocument();
      expect(screen.getByText(/That code changes every month/i)).toBeInTheDocument();
    });

    it('names every Pro key the browser stores, and where', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      const text = (container.textContent ?? '').replace(/\s+/g, ' ');

      expect(text).toMatch(/in your browser's local and session storage/);
      for (const key of [
        'su-pro-export',
        'su-pro-last-visit',
        'su-pro-lapsed',
        'su-pro-pending-key',
      ]) {
        expect(text, key).toContain(key);
      }
      expect(text).toMatch(/It is deleted when Pro ends\./);
    });

    it('says what the licence reply carries, that we keep none of it, and when we check', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      const text = (container.textContent ?? '').replace(/\s+/g, ' ');

      expect(text).toMatch(/reply includes the name, email address and phone number/);
      expect(text).toMatch(/keeps nothing else/);
      expect(text).toMatch(/at most once a day, and when you open the export or "Your Pro"/);
      // The v1.7 sentence understated the checks once #362 validated on every open.
      expect(text).not.toMatch(/at most once per browser session/);
    });

    it('states that Pro stops ads, the consent tool and Google Analytics, and qualifies it', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);
      const text = (container.textContent ?? '').replace(/\s+/g, ' ');

      expect(text).toMatch(/and optional Pro passes, cover its running costs/);
      expect(text).toMatch(
        /With Pro active, Google's ad script, its consent tool and Google Analytics are not loaded/
      );
      expect(text).toMatch(/including the documentation pages/);
      expect(text).toMatch(/a script that has already started keeps running until you reload/);
      expect(text).toMatch(/Google Analytics is not loaded in a browser where Pro is active/);
      expect(text).not.toMatch(/optional paid export/);
    });
  });

  describe('back button', () => {
    it('should render the back button', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      const backButton = screen.getByRole('button', { name: /back to home/i });
      expect(backButton).toBeInTheDocument();
    });

    it('should call onBack when back button is clicked', async () => {
      const user = userEvent.setup();
      render(<PrivacyPolicy onBack={mockOnBack} />);

      const backButton = screen.getByRole('button', { name: /back to home/i });
      await user.click(backButton);

      expect(mockOnBack).toHaveBeenCalledTimes(1);
    });
  });

  describe('accessibility', () => {
    it('should use semantic article element', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      expect(screen.getByRole('article')).toBeInTheDocument();
    });

    it('should have proper heading hierarchy', () => {
      render(<PrivacyPolicy onBack={mockOnBack} />);

      // Main heading is h1
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/privacy policy/i);

      // Section headings are h2
      const h2Headings = screen.getAllByRole('heading', { level: 2 });
      expect(h2Headings.length).toBeGreaterThanOrEqual(9);

      // Subsection headings are h3
      const h3Headings = screen.getAllByRole('heading', { level: 3 });
      expect(h3Headings.length).toBeGreaterThanOrEqual(4);
    });

    it('should have header element containing the main heading', () => {
      const { container } = render(<PrivacyPolicy onBack={mockOnBack} />);

      const header = container.querySelector('header');
      expect(header).toBeInTheDocument();
      expect(header).toContainElement(screen.getByRole('heading', { level: 1 }));
    });
  });
});
