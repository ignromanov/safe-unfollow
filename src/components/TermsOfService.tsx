import { ScrollText, AlertTriangle, Scale, FileText, Mail, ArrowLeft } from 'lucide-react';

interface TermsOfServiceProps {
  onBack: () => void;
}

export function TermsOfService({ onBack }: TermsOfServiceProps) {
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
            <ScrollText className="w-8 h-8 text-primary-strong" aria-hidden="true" />
          </div>
          <h1 className="text-4xl md:text-5xl font-display font-bold">Terms of Service</h1>
        </div>
        <p className="text-muted-foreground text-lg">Last updated: December 22, 2026</p>
      </header>

      {/* Content */}
      <div className="space-y-12">
        {/* TL;DR */}
        <section className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-6 md:p-8">
          <h2 className="text-xl font-display font-bold mb-4 flex items-center gap-3">
            <Scale className="w-5 h-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            TL;DR — Key Points
          </h2>
          <ul className="space-y-3 text-muted-foreground">
            <li className="flex items-start gap-3">
              <span className="text-amber-600 dark:text-amber-400 font-bold">1.</span>
              <span>
                {/* Naming Pro here is what keeps the summary from contradicting §2.1 one
                    screen below it. */}
                <strong className="text-foreground">Free to Use</strong> — SafeUnfollow.app is free
                and open-source under the AGPL-3.0 license. Pro — the complete export file and no
                ads — is an optional pass you pay for once, for a fixed term.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-amber-600 dark:text-amber-400 font-bold">2.</span>
              <span>
                <strong className="text-foreground">Your Responsibility</strong> — You're
                responsible for how you obtain and use your Instagram data.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-amber-600 dark:text-amber-400 font-bold">3.</span>
              <span>
                <strong className="text-foreground">No Warranties</strong> — The service is provided
                "as is" without guarantees.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="text-amber-600 dark:text-amber-400 font-bold">4.</span>
              <span>
                <strong className="text-foreground">Not Affiliated</strong> — We are not affiliated
                with Instagram or Meta.
              </span>
            </li>
          </ul>
        </section>

        {/* Section 1 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4 flex items-center gap-3">
            <FileText className="w-6 h-6 text-primary-strong" aria-hidden="true" />
            1. Acceptance of Terms
          </h2>
          <p className="text-muted-foreground">
            By accessing or using SafeUnfollow.app ("the Service"), you agree to be bound by these
            Terms of Service. If you do not agree to these terms, please do not use the Service.
          </p>
        </section>

        {/* Section 2 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">2. Description of Service</h2>
          <p className="text-muted-foreground mb-4">
            SafeUnfollow.app is a privacy-focused web application that allows you to analyze your
            Instagram follower data locally in your browser. The Service:
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4">
            <li>Processes Instagram data export files (ZIP format) entirely in your browser</li>
            <li>Identifies followers, following, mutual connections, and unfollowers</li>
            <li>Stores all data locally in your browser's IndexedDB</li>
            <li>Never transmits your Instagram data to any server</li>
          </ul>

          {/* The Pro sheet promises a refund. A promise made at checkout and
              nowhere in the Terms is one a buyer can hold against us, so the
              binding version lives here and is pinned by a test. Keep the
              address and the window in step with pro.sheet.refund (common.json).
              Text: velum-cdpo, v1.8 В5 (plans/…/impl/07d-b5-texts-velum.md). */}
          <h3 className="text-lg font-semibold mt-6 mb-3">2.1 Pro Passes and Refunds</h3>
          <p className="text-muted-foreground">
            The analysis is free: every badge, filter and account, at any export size. Pro is
            optional. It unlocks the complete export file (CSV, JSON or HTML report), and in the
            browsers where it is active it stops ad scripts and Google Analytics from loading. Pro
            features released while your pass is active are included for the rest of its term.
          </p>
          <p className="text-muted-foreground mt-4">
            A pass is a single payment for a fixed term — 30 days or one year from the date of
            purchase. It does not renew and you are never charged again. The price is shown before
            you pay, in your currency, on the checkout page of Dodo Payments, our payment provider.
          </p>
          <p className="text-muted-foreground mt-4">
            Your license key is for your personal use. It activates Pro in up to 3 browsers on a
            30-day pass and up to 30 browsers on a one-year pass; each browser you activate uses
            one. Keep it private: anyone who has it can use your activations.
          </p>
          <p className="text-muted-foreground mt-4">
            Sometimes we give out a free Pro key, for example to people who complete a survey. Such
            a key is shared by everyone who receives it. It works until the date shown with it and
            while it has activations left. Please use it in up to 3 browsers and do not pass it on.
          </p>
          <p className="text-muted-foreground mt-4">
            If Pro is not what you expected, email{' '}
            <a
              href="mailto:refunds@safeunfollow.app"
              className="text-primary-strong hover:underline"
            >
              refunds@safeunfollow.app
            </a>{' '}
            within 14 days of your purchase and we will refund it in full.
          </p>
          <p className="text-muted-foreground mt-4">
            If you bought the one-time export, your purchase keeps the terms it was sold under,
            including its 30-day refund window. It does not expire, and it now includes every Pro
            feature. It works in up to 30 browsers.
          </p>
        </section>

        {/* Section 3 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">3. User Responsibilities</h2>
          <p className="text-muted-foreground mb-4">By using the Service, you agree to:</p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4">
            <li>
              Only upload Instagram data exports that belong to you or that you have permission to
              analyze
            </li>
            <li>Comply with Instagram's Terms of Service when obtaining your data export</li>
            <li>Use the Service for personal, non-commercial purposes unless otherwise agreed</li>
            <li>
              Not attempt to reverse engineer, modify, or create derivative works for malicious
              purposes
            </li>
            <li>Not use the Service to harass, stalk, or harm others</li>
          </ul>
        </section>

        {/* Section 4 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">
            4. Instagram Data and Third-Party Services
          </h2>

          <h3 className="text-lg font-semibold mt-6 mb-3">4.1 Not Affiliated with Instagram</h3>
          <p className="text-muted-foreground">
            SafeUnfollow.app is an independent project and is not affiliated with, endorsed by, or
            sponsored by Instagram, Meta, or any of their subsidiaries. "Instagram" is a trademark
            of Meta Platforms, Inc.
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">4.2 Data Export Compliance</h3>
          <p className="text-muted-foreground">
            The Service uses Instagram's official data export feature (available through Instagram
            Settings › Your Activity › Download Your Information). This is a GDPR/CCPA-compliant
            feature provided by Instagram. You are responsible for following Instagram's procedures
            to obtain your data export.
          </p>

          <h3 className="text-lg font-semibold mt-6 mb-3">4.3 External Links</h3>
          <p className="text-muted-foreground">
            The Service may contain links to Instagram profiles. Clicking these links will take you
            to Instagram.com, which is governed by Instagram's own terms and privacy policy.
          </p>
        </section>

        {/* Section 5 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">5. Intellectual Property</h2>

          <h3 className="text-lg font-semibold mt-6 mb-3">5.1 Open Source License</h3>
          <p className="text-muted-foreground">
            SafeUnfollow.app is open-source software released under the GNU Affero General Public
            License, version 3 only (AGPL-3.0-only). You may use, copy, modify, and distribute the
            software under that license&apos;s terms. If you let other people use a modified version
            over a network, the license requires you to offer them its source code. Versions up to
            and including v1.7.0 were released under the MIT License, and those copies remain
            available under it. The source code is available at{' '}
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

          <h3 className="text-lg font-semibold mt-6 mb-3">5.2 Trademarks</h3>
          <p className="text-muted-foreground">
            The SafeUnfollow and SafeUnfollow.app names, logo, and branding are proprietary. The
            AGPL-3.0 license applies to the code, not to our trademarks.
          </p>
        </section>

        {/* Section 6 - Disclaimer */}
        <section className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-6 md:p-8">
          <h2 className="text-2xl font-display font-bold mb-4 flex items-center gap-3">
            <AlertTriangle
              className="w-6 h-6 text-rose-600 dark:text-rose-400"
              aria-hidden="true"
            />
            6. Disclaimer of Warranties
          </h2>
          <p className="text-muted-foreground mb-4">
            THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND,
            EITHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO:
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4">
            <li>Implied warranties of merchantability or fitness for a particular purpose</li>
            <li>Warranties that the Service will be uninterrupted, error-free, or secure</li>
            <li>Warranties regarding the accuracy or reliability of any results obtained</li>
            <li>Warranties that the Service will meet your specific requirements</li>
          </ul>
          <p className="text-muted-foreground mt-4 text-sm">
            We make reasonable efforts to provide accurate analysis, but Instagram's data export
            format may change without notice, potentially affecting results.
          </p>
        </section>

        {/* Section 7 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">7. Limitation of Liability</h2>
          <p className="text-muted-foreground mb-4">
            TO THE MAXIMUM EXTENT PERMITTED BY LAW, IN NO EVENT SHALL SAFEUNFOLLOW.APP, ITS
            CREATORS, CONTRIBUTORS, OR AFFILIATES BE LIABLE FOR:
          </p>
          <ul className="list-disc list-inside space-y-2 text-muted-foreground ms-4">
            <li>Any indirect, incidental, special, consequential, or punitive damages</li>
            <li>Loss of profits, data, use, or goodwill</li>
            <li>Any damages arising from your use or inability to use the Service</li>
            <li>Any actions taken based on the analysis provided by the Service</li>
          </ul>
          <p className="text-muted-foreground mt-4">
            Our total liability to you for any claim relating to the Service is limited to the
            amount you paid us for Pro in the 12 months before the claim arose, or zero if you paid
            nothing.
          </p>
          <p className="text-muted-foreground mt-4">
            Nothing in these Terms limits any right you have under consumer protection law that
            cannot be waived or limited by contract.
          </p>
        </section>

        {/* Section 8 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">8. Indemnification</h2>
          <p className="text-muted-foreground">
            You agree to indemnify and hold harmless SafeUnfollow.app and its creators from any
            claims, damages, losses, or expenses (including legal fees) arising from your use of the
            Service or violation of these Terms.
          </p>
        </section>

        {/* Section 9 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">9. Service Availability</h2>
          <p className="text-muted-foreground">
            We do not guarantee that the Service will be available at all times. We may modify,
            suspend, or discontinue the Service at any time without notice. Since all processing
            happens locally in your browser, the core functionality may continue to work even if our
            servers are unavailable.
          </p>
        </section>

        {/* Section 10 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">10. Changes to Terms</h2>
          <p className="text-muted-foreground">
            We reserve the right to modify these Terms at any time. Changes will be posted on this
            page with an updated "Last updated" date. Your continued use of the Service after
            changes constitutes acceptance of the modified Terms.
          </p>
        </section>

        {/* Section 11 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">11. Governing Law</h2>
          <p className="text-muted-foreground">
            These Terms shall be governed by and construed in accordance with the laws of the
            jurisdiction in which the Service operator resides, without regard to conflict of law
            principles.
          </p>
        </section>

        {/* Section 12 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4">12. Severability</h2>
          <p className="text-muted-foreground">
            If any provision of these Terms is found to be unenforceable or invalid, that provision
            shall be limited or eliminated to the minimum extent necessary, and the remaining
            provisions shall remain in full force and effect.
          </p>
        </section>

        {/* Section 13 */}
        <section>
          <h2 className="text-2xl font-display font-bold mb-4 flex items-center gap-3">
            <Mail className="w-6 h-6 text-primary-strong" aria-hidden="true" />
            13. Contact
          </h2>
          <p className="text-muted-foreground">
            For questions about these Terms of Service, please contact us at:{' '}
            <a href="mailto:hello@safeunfollow.app" className="text-primary-strong hover:underline">
              hello@safeunfollow.app
            </a>
          </p>
        </section>

        {/* Acceptance Notice */}
        <section className="mt-12 p-6 bg-card border border-border rounded-2xl">
          <p className="text-muted-foreground text-center">
            By using SafeUnfollow.app, you acknowledge that you have read, understood, and agree to
            be bound by these Terms of Service.
          </p>
        </section>
      </div>
    </article>
  );
}
