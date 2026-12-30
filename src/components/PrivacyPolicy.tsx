import { Shield, Database, Eye, Lock, Mail, ArrowLeft } from 'lucide-react';

interface PrivacyPolicyProps {
  onBack: () => void;
}

export function PrivacyPolicy({ onBack }: PrivacyPolicyProps) {
  return (
    <article className="py-12 md:py-20 max-w-2xl mx-auto">
      {/* Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-8 group"
      >
        <ArrowLeft
          size={18}
          aria-hidden="true"
          className="rtl:rotate-180 group-hover:-translate-x-1 group-hover:rtl:translate-x-1 transition-transform"
        />
        <span className="font-medium">Back to Home</span>
      </button>

      {/* Header */}
      <header className="mb-12">
        <div className="flex items-center gap-4 mb-6">
          <div className="p-3 bg-primary/10 rounded-2xl">
            <Shield className="w-8 h-8 text-primary-strong" aria-hidden="true" />
          </div>
          <h1 className="text-4xl md:text-5xl font-display font-bold">Privacy Policy</h1>
        </div>
        <p className="text-muted-foreground text-lg">Last updated: January 5, 2027</p>
      </header>

      {/* Content */}
      <div className="space-y-12">
        {/* TL;DR */}
        <section className="bg-primary/5 border border-primary/20 rounded-2xl p-6 md:p-8">
          <h2 className="text-xl font-display font-bold mb-4 flex items-center gap-3">
            <Lock className="w-5 h-5 text-primary-strong" aria-hidden="true" />
            TL;DR — Privacy Summary
          </h2>
          <ul className="space-y-3 text-muted-foreground">
            <li className="flex items-start gap-3">
              <span className="text-primary-strong font-bold">1.</span>
              <span>
                <strong className="text-foreground">100% Local Processing</strong> — Your Instagram
                data never leaves your device. We cannot see, access, or store your follower
                information.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-primary-strong font-bold">2.</span>
              <span>
                <strong className="text-foreground">No Account Required</strong> — No login, no
                registration, no personal information collected.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-primary-strong font-bold">3.</span>
              <span>
                <strong className="text-foreground">Optional Analytics</strong> — We use
                privacy-friendly analytics that you can disable with one click.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-primary-strong font-bold">4.</span>
              <span>
                <strong className="text-foreground">Ads Keep This Free</strong> — We show ads from
                Google AdSense, which set their own cookies. They can never be targeted using your
                Instagram data, because that data never reaches us or Google. See section 5.4.
              </span>
            </li>
          </ul>
        </section>

        {/* Section 1 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4 flex items-center gap-3">
            <Database className="w-6 h-6 text-primary-strong" aria-hidden="true" />
            1. Data We Process Locally
          </h2>
          <p className="text-muted-foreground mb-4">
            When you upload your Instagram data export (ZIP file), all processing happens entirely
            within your web browser:
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4">
            <li>Your followers and following lists</li>
            <li>
              The other account lists in the export: close friends, restricted accounts, follow
              requests you sent, accounts you recently unfollowed, and suggestions you dismissed
            </li>
            <li>Account relationships (mutual, non-mutual, etc.)</li>
            <li>Timestamps from Instagram's export</li>
            <li>
              Cleanup marks you set on accounts (unfollowed, removed follower, followed, blocked,
              request cancelled, keep, or gone), saved in a local IndexedDB store in your browser
            </li>
          </ul>
          <p className="text-muted-foreground mt-4">
            Your browser opens only these lists. To find them it reads the names of the files in the
            ZIP, and to make the fingerprint described in section 2.2 it reads the first and last
            megabyte of the ZIP, whatever they hold. It does not open your messages or photos.
          </p>
          <div className="mt-4 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
            <p className="text-sm text-emerald-700 dark:text-emerald-400 font-medium">
              This data is stored in IndexedDB (your browser's local database) and never transmitted
              to any server. We physically cannot access your Instagram data.
            </p>
          </div>
        </section>

        {/* Section 2 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">2. Data We Collect</h2>
          <p className="text-muted-foreground mb-4">
            We collect minimal analytics to improve the service. They never store your IP address or
            anything that names you:
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">2.1 Analytics (Optional)</h3>
          {/* Text: velum-cdpo, v1.8 В2/В5 (plans/…/impl/07d-b5-texts-velum.md). Listed by
              class, not by event name: the allowlist test is what holds the list closed. */}
          <p className="text-muted-foreground mb-4">
            We use self-hosted Umami and pageview-only Google Analytics 4 (section 5.7). Our code
            can only send Umami the event names and properties on a fixed list, and a test fails if
            anything else is added.
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4">
            <li>
              <strong className="text-foreground">On every visit:</strong> the pages you view,
              including the documentation, and in what order, your device type, browser and
              operating system, screen size and language, your country (estimated from your IP
              address, which is not stored), and the site or campaign that referred you.
            </li>
            <li>
              <strong className="text-foreground">How you use the app:</strong> which screens,
              buttons, filters, ready-made lists, badges and sort orders you use, how long you stay
              on the results, and roughly how long the export guide stays open (a range such as
              &ldquo;10–29 seconds&rdquo;) and how you close it. For a search, how many characters
              it has and how many accounts it found — never the text you type. When you use the
              cleanup queue, or come back within seven days of marking accounts: how many accounts
              you mark in a visit by mark type, how many of them from the queue and how many from
              the list, how many you set aside for later, whether you reached the daily limit, a
              range for the last seven days (such as &ldquo;20–49&rdquo;), whether you marked any
              the day before, how often the queue's questions are shown and answered, whether your
              browser could read your saved marks, whether the site is open inside another app, and
              whether you showed marked accounts from the list header or the filters. Your browser
              works out the range from marks that stay on your device. Never which accounts you
              marked.
            </li>
            <li>
              <strong className="text-foreground">
                Your export, as numbers and a few fixed labels:
              </strong>{' '}
              its account count, file size and format, how many accounts each badge holds, and how
              many a filter or a ready-made list shows. Also whether your followers or following
              list looks incomplete and, if we show you a notice about it, what you press there.
              Never the accounts or dates behind that. With the cleanup numbers above, also whether
              the earliest follow date in your export is less than 180 days old, never the date
              itself. Never a username, never a profile link, never the file's contents.
            </li>
            <li>
              <strong className="text-foreground">Pro and purchases:</strong> when the Pro screen is
              opened and from where, roughly how long it stays open (a range such as "3–9 seconds")
              and which pass is selected when you close it, which pass and which export format you
              choose, when you start a payment, and whether this browser has Pro. While Pro is
              active, one event per visit says which pass you hold and roughly how long it has been
              since your last visit (a range such as "2–3 days"). Your browser works this out from a
              date it keeps only on your device (section 2.2). Your license key, activation id,
              purchase date and email address are never sent to analytics.
            </li>
            <li>
              <strong className="text-foreground">Errors and speed:</strong> the type of an error if
              one happens, and how fast pages load. If a page itself fails, also the browser's
              technical error message and a list of the page parts it failed in.
            </li>
          </ul>
          <p className="text-muted-foreground mt-4">
            Umami groups the events from one browser into sessions using a code derived from your IP
            address and browser. That code changes every month, and the IP address is not stored. So
            visits within a month can be linked to each other, but no identifier follows you from
            one month to the next.
          </p>
          <p className="text-muted-foreground mt-4">
            <strong className="text-foreground">You can disable analytics</strong> via "Don't Track
            Me" in the footer.
          </p>
          <p className="text-muted-foreground mt-4">
            Umami runs on our own server, a virtual machine we rent from OVHcloud in Canada.
            Requests to it (<code>m.safeunfollow.app</code>) pass through Cloudflare on the way, and
            nightly copies of its database are stored in Cloudflare's R2 storage and deleted after
            30 days. We keep analytics records for 25 months, then delete them.
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">2.2 Local Storage and Cookies</h3>
          <p className="text-muted-foreground">
            We store the following in your browser's local and session storage:
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4 mt-2">
            <li>Theme preference (dark/light mode) and language</li>
            <li>
              The export you loaded: its file name, size and account count, when you loaded it, and
              a fingerprint of the file, so the site can find it again when you come back. "Clear
              Data" removes them.
            </li>
            <li>Analytics opt-out preference</li>
            <li>Display choices: the filters you selected, and hints or notices you have hidden</li>
            <li>
              Cleanup queue flags (<code>su-cleanup-stopped-day</code>,{' '}
              <code>su-cleanup-above-pace-day</code>, <code>su-cleanup-ask-paused</code>) — local
              calendar dates remembering if you paused cleanup or confirmed going above the
              recommended daily pace today, and whether you paused the &ldquo;What did you do
              with&rdquo; question, cleared by Clear Data and never sent anywhere.
            </li>
            <li>
              Open cleanup question (<code>su-cleanup-return-resume</code>, session storage) — the
              account a &ldquo;What did you do with&rdquo; question was about while you open Pro, so
              the question is still there when you come back from the payment page. Kept only for
              that browser tab, removed once you answer or close it, and never sent anywhere.
            </li>
            <li>
              Open cleanup list (<code>su-cleanup-list</code>, session storage) — which ready-made
              list you are going through, so the queue can continue with it when you come back. It
              holds no accounts and no dates. Kept only for that browser tab, and removed by
              &quot;Clear Data&quot;.
            </li>
            <li>
              Your file request (<code>su-export-requested-at</code>) — the time you told us you had
              asked Instagram for your file, so the upload page can ask whether it is ready. It is
              removed when your file is read, when you press &ldquo;Hide&rdquo; or &ldquo;Clear
              Data&rdquo;, or the next time you open the upload page after 4 days. While you are in
              Instagram, this browser tab also remembers that a question is open (
              <code>su-export-asked</code>, session storage), until you answer or close it, your
              file is read, or you press &ldquo;Clear Data&rdquo;. Neither value is sent anywhere;
              analytics only records that you said you had requested the file (section 2.1).
            </li>
            <li>
              Pro license (<code>su-pro-export</code>) — the license key from your purchase, the
              activation id Dodo Payments issued for this browser, your pass type and when it was
              last checked, stored so Pro stays active here. Treat it like a password.
            </li>
            <li>
              Last Pro visit (<code>su-pro-last-visit</code>) — the time this browser last opened a
              page with Pro active. It is used only to work out the range in section 2.1 and is
              never sent anywhere. It is deleted when Pro ends.
            </li>
            <li>
              A note that Pro is no longer active (<code>su-pro-lapsed</code>), so the site can tell
              you once.
            </li>
            <li>
              Until you close the tab (session storage): the campaign that brought you here and the
              first button you pressed, used for the analytics in section 2.1; an export window to
              reopen if the page has to reload; and markers that keep an animation or an automatic
              reload from repeating.
            </li>
            <li>
              A license key on its way to activation (<code>su-pro-pending-key</code>, session
              storage) — kept only between your return from checkout and the end of activation, so a
              page reload does not lose it, and deleted as soon as activation finishes, whether or
              not it succeeded.
            </li>
            <li>
              Where a payment was started (<code>su-pro-checkout-source</code>, session storage) —
              the name of the place you opened Pro from, such as the export or the cleanup queue, so
              the site can show the right next step after you pay. It holds nothing from your
              export. It is deleted when you return from a completed payment, or when you close the
              tab.
            </li>
          </ul>
          <p className="text-muted-foreground mt-4">
            Google Analytics 4 sets <code>_ga</code> cookies when active (section 5.7), and Google's
            consent tool stores your ad choice (see section 5.4).
          </p>
        </section>

        {/* Section 3 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">3. Data We Do NOT Collect</h2>
          <p className="text-muted-foreground mb-4">
            To be absolutely clear, we never collect or have access to:
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4">
            <li>Your Instagram username or profile</li>
            <li>Your followers or following lists</li>
            <li>Any content from your Instagram export</li>
            <li>Your email address or personal information</li>
            <li>Your IP address — our analytics never store it</li>
            <li>Any data that could identify you personally</li>
          </ul>
          <p className="text-muted-foreground mt-4">
            This describes what <strong className="text-foreground">we</strong> receive. Loading any
            page also involves third parties that serve it — our host and our ad provider — which
            necessarily see your IP address, as any website you visit does. Section 5 lists them.
          </p>
        </section>

        {/* Section 4 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">4. How Your Data is Protected</h2>

          <h3 className="text-lg font-semibold mt-6 mb-3">4.1 Browser Sandboxing</h3>
          <p className="text-muted-foreground">
            All data processing occurs within your browser's security sandbox. IndexedDB storage is:
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4 mt-2">
            <li>Isolated to this website only</li>
            <li>Inaccessible to other websites or applications</li>
            <li>Encrypted at rest by modern browsers</li>
            <li>Deleted when you clear browser data</li>
          </ul>

          <h3 className="text-lg font-semibold mt-6 mb-3">4.2 No Server Storage of Your Export</h3>
          <p className="text-muted-foreground">
            The website itself is static files (HTML, CSS, JavaScript): no server receives your
            Instagram export, and there are no user accounts. The one database we run holds the
            analytics described in section 2.1 — never your export, your usernames or your follower
            lists.
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">4.3 Open Source</h3>
          <p className="text-muted-foreground">
            Our code is open source under the AGPL-3.0 license. You can audit exactly what the
            application does at{' '}
            <a
              href="https://github.com/ignromanov/safe-unfollow"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-strong hover:underline"
            >
              GitHub
              <span className="sr-only"> (opens in new tab)</span>
            </a>
            .
          </p>

          {/* Every claim about the report here is one html-privacy-gate.test.ts
              enforces on the generated file. Whether a given viewer honours the
              file's CSP is not verified, so nothing here says requests are
              blocked — only what the file contains and what it asks for. */}
          <h3 className="text-lg font-semibold mt-6 mb-3">4.4 Files You Export</h3>
          <p className="text-muted-foreground">
            When you download an export, the file is built inside your browser and saved straight to
            your device; it is not sent anywhere on the way. Once saved, it is an ordinary file: the
            browser protections above no longer apply to it, clearing this site's data does not
            delete it, and anyone you share it with can read the accounts it lists. Its name carries
            the download date, never your Instagram username.
          </p>
          <p className="text-muted-foreground mt-4">
            The HTML report contains no scripts and nothing it would load from the internet — no
            images, fonts or styles from elsewhere — and it carries a rule telling the browser that
            opens it not to let the page load anything. Its links, to Instagram profiles and one
            back to this site, work like any other link: following one opens that site. The link
            back to this site carries the tag <code>from=report</code>, the same in every report, so
            our analytics can count visits that come from reports. Nothing from your file is added
            to it.
          </p>
        </section>

        {/* Section 5 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">5. Third-Party Services</h2>

          <h3 className="text-lg font-semibold mt-6 mb-3">
            5.1 Hosting and network (Cloudflare, OVHcloud)
          </h3>
          <p className="text-muted-foreground">
            Our website is served by Cloudflare, and requests to our analytics server pass through
            Cloudflare as well. Like any network that carries a web request, Cloudflare processes
            your IP address and may keep standard server logs (IP addresses, request timestamps) as
            part of its infrastructure. Our analytics server runs on a virtual machine rented from
            OVHcloud in Canada (section 2.1); OVHcloud stores that machine's disk, including the
            analytics database. See{' '}
            <a
              href="https://www.cloudflare.com/privacypolicy/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-strong hover:underline"
            >
              Cloudflare's Privacy Policy
              <span className="sr-only"> (opens in new tab)</span>
            </a>{' '}
            and{' '}
            <a
              href="https://www.ovhcloud.com/en-ca/terms-and-conditions/privacy-policy/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-strong hover:underline"
            >
              OVHcloud's Privacy Policy
              <span className="sr-only"> (opens in new tab)</span>
            </a>
            .
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">5.2 Payments (Dodo Payments)</h3>
          <p className="text-muted-foreground">
            If you choose to unlock Pro Export, clicking the purchase button redirects you to Dodo
            Payments, our payment provider (merchant of record), where any payment details you enter
            are handled entirely by them — we never see or store them. Your Instagram export is not
            sent anywhere during this: the file you download is still generated inside your browser.
            See{' '}
            <a
              href="https://dodopayments.com/privacy-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-strong hover:underline"
            >
              Dodo Payments' Privacy Policy
              <span className="sr-only"> (opens in new tab)</span>
            </a>
            .
          </p>
          <p className="text-muted-foreground mt-4">
            The link that takes you there names the pass you chose and the page to bring you back
            to. It also carries three things about the visit, so that a completed payment can be
            matched to the page it started from: whether you are on a phone or a big screen, the
            language you are reading in, and your country. The country is worked out from your
            device's own time zone setting — we never ask anyone else where you are. The number of
            accounts in your export is not among them.
          </p>
          <p className="text-muted-foreground mt-4">
            After a successful payment, Dodo Payments sends you back to this site with your license
            key, a payment reference and the email address you used at checkout attached to the web
            address. We remove all of them from the address bar on the first render, so they do not
            reach your browser history, the referrer sent to other sites, or our analytics. One copy
            is outside our reach: like every request to this site, that web address is recorded in
            our hosting provider's short-term request log before any of our code runs. We do not
            read those logs to identify buyers, and we store your email address nowhere else.
          </p>
          <p className="text-muted-foreground mt-4">
            Activating Pro sends your license key to Dodo Payments' license service (
            <code>live.dodopayments.com</code>) to register this browser. Dodo Payments' reply
            includes the name, email address and phone number on your purchase. Our code reads only
            the activation id and the product from it and keeps nothing else, and the reply is
            neither logged nor passed to analytics. We check the key again from time to time — in
            the background at most once a day, and when you open the export or "Your Pro" — and each
            check also sends the activation id. No part of your Instagram data is included in any of
            these requests.
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">5.3 External Links</h3>
          <p className="text-muted-foreground">
            When you click on an Instagram profile, you are redirected to Instagram.com. Instagram's
            privacy policy applies to any interaction on their platform.
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">5.4 Advertising (Google AdSense)</h3>
          <p className="text-muted-foreground">
            The analysis is free at any export size. Ads from Google AdSense, and optional Pro
            passes, cover its running costs. Google, as a third-party vendor, uses cookies and
            similar technologies to serve and measure those ads, and receives the data any web
            request carries — your IP address, browser and the page URL the ad appears on.
          </p>
          <div className="mt-4 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
            <p className="text-sm text-emerald-700 dark:text-emerald-400 font-medium">
              Ads are never targeted using your Instagram data. Your export is parsed inside your
              browser and stored only in IndexedDB, and our code never sends any part of it to us or
              to Google — no ad request we make carries it.
            </p>
          </div>
          <p className="text-muted-foreground mt-4">
            Two of those ad units are ours: one on the home page and one on the upload screen. The
            results screen has none of ours, but we start Google's ad script there once your list is
            shown, if it is not already running. Google also serves placements of its own choosing,
            which can appear on any screen once its script is running — including a full-screen ad
            shown between pages. We do not select those and cannot list them here.
          </p>
          <p className="text-muted-foreground mt-4">
            The upload screen is where your export is read, so Google's ad script is usually already
            running in the same page while that happens. Like any script on a web page, it runs
            alongside our own code rather than walled off from it. What keeps your export out of
            advertising is that our code never hands it over, not a barrier between the two — which
            is why the code is open for you to check (section 4.3).
          </p>
          <p className="text-muted-foreground mt-4">
            We never start Google's ad script on the sample-data page, so opening it directly leaves
            it free of ads. If you have already opened the home, upload or results screen in the
            same visit, the script is loaded and Google's own placements can follow you to any
            screen, including that one; reloading the tab clears it.
          </p>
          <p className="text-muted-foreground mt-4">
            If you are in the EEA, UK or Switzerland, a consent dialog from Google's certified
            consent management platform appears before personalized ads are served, and your choice
            is remembered on your device. You can reopen it at any time to change or withdraw
            consent. Everywhere else, you can turn off ad personalization at{' '}
            <a
              href="https://myadcenter.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-strong hover:underline"
            >
              My Ad Center
              <span className="sr-only"> (opens in new tab)</span>
            </a>
            . Details of Google's own processing are in{' '}
            <a
              href="https://policies.google.com/technologies/partner-sites"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-strong hover:underline"
            >
              How Google uses information from sites that use its services
              <span className="sr-only"> (opens in new tab)</span>
            </a>
            .
          </p>
          <p className="text-muted-foreground mt-4">
            On desktop computers, Google's consent tool also checks whether an ad blocker is
            stopping the ads on this site. If it finds one, it can show a message asking you to
            allow ads here. According to Google, in the EEA, UK and Switzerland this check runs only
            if you have given consent. We see the results only as totals in our AdSense account. You
            can keep your blocker on: the analysis works the same without ads.
          </p>

          {/* Holds only while RescuePlanBanner is hidden for Pro (velum-cdpo В5 §3). */}
          <p className="text-muted-foreground mt-4">
            <strong className="text-foreground">With Pro active</strong>, Google's ad script, its
            consent tool and Google Analytics are not loaded on any page of this site in that
            browser, including the documentation pages, and we do not show our own affiliate
            recommendations. If you activate Pro during a visit, ads already on the page are hidden
            at once, but a script that has already started keeps running until you reload the page
            or open the site again.
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">5.5 Affiliate Links</h3>
          <p className="text-muted-foreground">
            This site currently shows no affiliate links. The partner link that used to sit on the
            upload screen has been replaced by one of the ad units described in section 5.4, and the
            tool suggestions on the results screen are switched off.
          </p>
          <div className="mt-4 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
            <p className="text-sm text-emerald-700 dark:text-emerald-400 font-medium">
              If an affiliate link returns, it will be labelled where it appears, nothing will be
              sent to the partner until you click it, and this section will say where it is before
              it goes live.
            </p>
          </div>

          <h3 className="text-lg font-semibold mt-6 mb-3">5.6 Feedback Form (Tally)</h3>
          <p className="text-muted-foreground">
            The results screen carries a feedback link. Nothing reaches Tally until the form is
            opened — the script included: opening it loads Tally's widget, which then receives
            whatever you type, plus your language, the page you opened it from, and the site
            version.
          </p>
          <p className="text-muted-foreground mt-4">
            Tally uses Cloudflare Turnstile to check that whoever opened the form is not a bot, and
            Turnstile processes the opener's IP address to do that check.
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">
            5.7 Audience Measurement (Google Analytics 4)
          </h3>
          <p className="text-muted-foreground">
            To verify monthly sessions for ad networks, we run Google Analytics 4 (
            <code>G-JQFNBYQQXZ</code>) with Google Signals and ad personalization off. It logs page
            views and traffic sources, and never receives any custom events or measurements from
            your Instagram export. Consent Mode v2 denies <code>_ga</code> cookies in the EEA, UK
            and Switzerland until granted; "Don't Track Me" disables it and clears them. Google
            Analytics is not loaded in a browser where Pro is active (section 5.4).
          </p>
        </section>

        {/* Section 6 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">6. Children's Privacy</h2>
          <p className="text-muted-foreground">
            This service is not intended for children under 13 years of age. We do not knowingly
            collect any information from children. Since all data processing is local and we collect
            no personal information, there is no data to protect or delete.
          </p>
        </section>

        {/* Section 7 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">7. Your Rights</h2>
          <p className="text-muted-foreground mb-4">
            Since we don't collect personal data, traditional data rights (access, deletion,
            portability) don't apply in the usual sense. However:
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4">
            <li>
              <strong className="text-foreground">Delete your data:</strong> Clear your browser's
              IndexedDB storage or use the "Clear Data" button in the app, which removes both your
              loaded Instagram export and your saved cleanup marks. Files you have exported stay on
              your device until you delete them yourself (section 4.4)
            </li>
            <li>
              <strong className="text-foreground">Opt out of analytics:</strong> Click "Don't Track
              Me" in the footer
            </li>
            <li>
              <strong className="text-foreground">Change your ad consent:</strong> Reopen the
              consent dialog (EEA, UK, Switzerland) or use Google's My Ad Center — see section 5.4
            </li>
            <li>
              <strong className="text-foreground">Audit the code:</strong> Review our open-source
              codebase on GitHub
            </li>
          </ul>
        </section>

        {/* Section 8 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">8. Changes to This Policy</h2>
          <p className="text-muted-foreground">
            We may update this Privacy Policy from time to time. Changes will be posted on this page
            with an updated "Last updated" date. Continued use of the service after changes
            constitutes acceptance of the updated policy.
          </p>
        </section>

        {/* Section 9 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4 flex items-center gap-3">
            <Mail className="w-6 h-6 text-primary-strong" aria-hidden="true" />
            9. Contact Us
          </h2>
          <p className="text-muted-foreground">
            If you have questions about this Privacy Policy or want to exercise your data rights,
            please contact us at:{' '}
            <a
              href="mailto:privacy@safeunfollow.app"
              className="text-primary-strong hover:underline"
            >
              privacy@safeunfollow.app
            </a>
          </p>
        </section>

        {/* Trust Badge */}
        <section className="mt-12 p-6 bg-card border border-border rounded-2xl flex items-center gap-4">
          <Eye className="w-10 h-10 text-primary-strong shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold text-lg">Privacy by Design</p>
            <p className="text-muted-foreground">
              We built SafeUnfollow.app with privacy as the foundation, not an afterthought. Your
              data stays yours — always.
            </p>
          </div>
        </section>
      </div>
    </article>
  );
}
