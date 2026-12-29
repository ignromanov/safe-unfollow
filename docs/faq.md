---
title: "SafeUnfollow FAQ: Free Instagram Unfollow Tracker, No Login"
description: 'Answers to common questions about SafeUnfollow, the Instagram unfollow tracker: how it works without login, why it''s free, and how your data stays private.'
last_updated: 2026-12-22
faq_schema: faq-schema/faq.json
---

# FAQ

Short answers about privacy, supported files, accuracy and what Pro adds. If an upload failed, [Troubleshooting](/docs/troubleshooting) lists the errors by the names the app shows.

## Privacy & security

### Is it safe? Where do my data go?
**Your Instagram export never leaves your browser.** [Is an unfollowers tracker safe?](/docs/is-it-safe) is the full answer — five facts you can check for yourself, the last of which needs no trust in us at all. What the rest of the site loads is answered on [the privacy page](/docs/privacy).

### Do I need my Instagram login/password?
**No.** SafeUnfollow needs only the ZIP file from Instagram's official Data Download feature, in JSON or HTML. No login credentials required.

### What data does the app access?
SafeUnfollow reads only the "Followers and Following" section of your Instagram data export. It doesn't access posts, messages, photos, or any other personal content.

### Is SafeUnfollow.app related to safeunfollow.com or to a browser extension called SafeUnfollow?
SafeUnfollow is the web app at safeunfollow.app. SafeUnfollow.app is not affiliated with safeunfollow.com or with any browser extension named SafeUnfollow. We do not publish a browser extension. Nothing we publish acts inside your Instagram account or asks for your Instagram login.

## Functionality

### What do "Not following back" and "Not followed back" mean?
- **Not following back** — accounts you follow who do not follow you back (requests you sent do not affect this count)
- **Not followed back** — accounts that follow you, but you do not follow them
- **Mutuals** — accounts that follow each other
- **Close friends** — accounts marked as close friends in Instagram

### Why are some accounts missing?
Instagram may split followers into multiple files (`followers_1.json`, `followers_2.json`, etc.). The app automatically merges these files when found. If your archive structure is unusual, ensure you:
- Set Date range to "All time" (Instagram picks "Last year", and older followers are left out)
- Left all information selected
- Uploaded every file, if Instagram gave you more than one

### What file formats are supported?
- **Input**: Instagram Data Download ZIP files (JSON or HTML)
- **Output**: A free sample of the first 10 accounts in the format you choose, then Pro for the full list as a readable report, CSV or JSON. Pro is a one-time payment: $7.99 for 30 days or $19.99 for a year, shown in your currency at checkout

## Technical

### Can I use it offline?
**Partly.** Pages and analyses you have already run keep working with the network off — the app caches what it has fetched, not the whole site. A first visit, and the first upload, need a connection. All computation is client-side either way.

### Does it work on mobile?
**Yes.** SafeUnfollow's layout is fully responsive, and most of its visitors use it on a phone. For large archives (10k+ accounts), desktop is more convenient due to better performance and screen space.

### What browsers are supported?
Modern browsers with JavaScript enabled:
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

### How many accounts can it handle?
SafeUnfollow is built for very large exports:
- **1,000,000+ accounts** — built and unit-tested for exports of 1,000,000+ accounts
- **Tested on a synthetic export of 1,000,000 accounts**: about 21 seconds from choosing the file to results, in desktop Chrome (November 2026). One desktop run; no phone has been tested at that size
- **Filter speed**: stays interactive for any badge combination, even at 1M accounts
- **Search speed**: near-instant with trigram/prefix indexes
## Comparison

### Why is this better than paid services?
- **Privacy**: 100% local processing, and the analytics we run never receive usernames or your export file
- **Transparency**: Open source, you can see exactly what it does
- **No login required**: Uses official Instagram data export
- **Free to analyze**: Every badge, filter and account — the one paid item is Pro, a one-time payment for 30 days or a year that unlocks the full export file, opens the ready-made lists in full and stops ad scripts from loading
- **Customizable**: Modify the code for your needs

### How does it compare to Instagram's built-in features?
Instagram doesn't provide unfollow tracking features. SafeUnfollow fills that gap using your own exported data, giving you insights Instagram doesn't offer.

## Troubleshooting

### The app shows "No data found" - what should I do?
The app calls this "No Follower Data Found" or "Incomplete Export": it opened your ZIP but did not find your follower lists.
1. Upload the file you already have first: both JSON and HTML are read. If the app says it could not read an HTML export, request it again with Format set to JSON.
2. If follower lists are missing, request the export again: leave all information selected and set Date range to "All time".
3. Verify the ZIP contains a `connections/followers_and_following/` folder, holding either `following.json` or `following.html`.
4. Open the [sample data](https://safeunfollow.app/sample) to check that the app works in your browser.

### My download is taking too long to process
- Large archives (20k+ accounts) may take 5-10 seconds to process
- Close other browser tabs to free up memory
- Use desktop browser for better performance

### The counts don't match what I see in Instagram
This is normal and expected:
- Instagram's live data changes constantly
- The export is a snapshot from when you requested it
- Some accounts may have been deleted or made private since the export
- The app shows the state at the time of your data export

## Development & support

### How to contribute or report a bug?
- **Issues**: [GitHub Issues](https://github.com/ignromanov/safe-unfollow/issues)
- **Pull Requests**: See [CONTRIBUTING.md](https://github.com/ignromanov/safe-unfollow/blob/main/CONTRIBUTING.md)
- **Security**: For security matters, see [SECURITY.md](https://github.com/ignromanov/safe-unfollow/blob/main/SECURITY.md)

### Can I modify the code for my needs?
**Yes.** The project is open source under the AGPL-3.0 license. You can:
- Fork the repository
- Modify the code
- Deploy your own version

If you let other people use a modified version over a network, the license requires you to offer
them its source code. Outside code changes are not being accepted right now, but issues are
welcome.

### Is there a roadmap for new features?
Yes! See [Project Roadmap](/docs/roadmap) for upcoming features. Already live:
- **PWA support** — install as an app from the browser menu
- **10 languages** — including Arabic with RTL support
- **3-way theme** — light/dark/system

## Advanced usage

### Can I compare data from different time periods?
Currently, the app analyzes one export at a time. Historical tracking with multiple data imports is planned; see the [roadmap](/docs/roadmap).

### How accurate are the results?
SafeUnfollow's results match your Instagram data export exactly. The app shows the exact state of your followers/following at the time you downloaded the data.

### Can I export my results?
Yes. Export ships today: choose a format and download the first 10 accounts free, or get the full list with Pro, a one-time payment that never renews: $7.99 for 30 days or $19.99 for a year. The paid export comes as CSV, JSON, or an HTML report you can open in a browser and print to PDF.

### Does the app work with private accounts?
Yes, the app works with any Instagram account type (public, private, business). It only processes the follower/following data from your export.

## Technical questions

### Why does the app need JavaScript?
The app reads your Instagram export in your browser, and it needs JavaScript to do that. Your Instagram export never leaves your browser.

### What if Instagram changes their data format?
The app is designed to handle various Instagram export formats. If Instagram changes their format, we'll update the app to support the new format.

### Is my data stored anywhere?
The accounts from your Instagram export are stored in your browser's IndexedDB for fast access. Your Instagram export never leaves your browser. You can clear data anytime by clearing browser data or uploading a new file.

### What languages are supported?
The app is available in **10 languages**: English, Spanish, Russian, German, Portuguese, Turkish, Indonesian, Japanese, Arabic (with RTL support), and French. The app auto-detects your browser language.

### Can I install it as an app?
**Yes!** The app is a PWA (Progressive Web App). Click "Install" in your browser to add it to your home screen.

## Community & support

### How can I contribute to the project?
- **Code contributions**: See [CONTRIBUTING.md](https://github.com/ignromanov/safe-unfollow/blob/main/CONTRIBUTING.md)
- **Bug reports**: [GitHub Issues](https://github.com/ignromanov/safe-unfollow/issues)
- **Feature requests**: [GitHub Discussions](https://github.com/ignromanov/safe-unfollow/discussions)
- **Documentation**: Help improve guides and add examples

### Is there a community or forum?
Yes! Join our [GitHub Discussions](https://github.com/ignromanov/safe-unfollow/discussions) for:
- Feature discussions
- User support
- Community tips and tricks
- Development updates

### How often is the app updated?
Updates are released regularly based on community feedback and development progress. Check the [roadmap](/docs/roadmap) for upcoming features.

### Can I suggest new features?
Absolutely! We welcome feature suggestions. Please use [GitHub Discussions](https://github.com/ignromanov/safe-unfollow/discussions) to share your ideas.
