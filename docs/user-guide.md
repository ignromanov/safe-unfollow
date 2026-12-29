---
title: "How to Use SafeUnfollow: Instagram Unfollow Tracker Guide"
description: 'Complete guide to SafeUnfollow, the Instagram unfollow tracker. Upload your ZIP file, filter unfollowers, search accounts and read the badges. Free and private.'
last_updated: 2026-12-22
---

# User Guide

This guide takes you from requesting your Instagram export to reading the results: who doesn't follow you back, what each badge means, and how to filter and search the list.

## Getting started

### What is SafeUnfollow?
SafeUnfollow is a privacy-focused tool that analyzes your Instagram data export to help you understand your follower relationships. It shows you who unfollowed you, who you follow but doesn't follow back, and provides insights into your Instagram network.

### Key benefits
- **Local processing**: Your Instagram export is read in your browser and never uploaded
- **No Login Required**: Uses official Instagram data export
- **Free to analyze**: Every badge, filter and account, at any export size — the one paid item is Pro, a one-time payment for 30 days or a year that unlocks the full export file, opens the ready-made lists in full and stops ad scripts from loading
- **Open Source**: Transparent and auditable code
- **10 Languages**: Including Arabic with RTL support
- **PWA Ready**: Install as an app from the browser menu
- **Handles 1M+ accounts**: Built and unit-tested for exports of 1,000,000+ accounts

## Step-by-step tutorial

### Step 1: Download your Instagram data
1. In the Instagram app, open Profile › ☰ › Meta Account (or Accounts Center) › Your information and permissions › Export your information
2. Choose Create export › Instagram › Export to device
3. Set Date range to "All time" and leave the other settings as they are
4. Press "Start export"
5. In a few minutes to a few hours the file appears under Available downloads on the same page. Download the ZIP there within 4 days

**Detailed instructions**: See [Instagram Export Guide](/docs/instagram-export)

### Step 2: Upload your data
1. Open the [upload page](https://safeunfollow.app/upload)
2. Press "Upload the ZIP", or drop the file there on a computer
3. Wait for processing to complete (usually under 5 seconds)
4. Your data is now ready for analysis!

![Upload your Instagram data](/docs/assets/upload-zip.png){: width="1024" height="640" loading="lazy" decoding="async"}
*Drag and drop your Instagram ZIP file to get started*

### Step 3: Explore your results
- **Start with the answer**: The page opens on "Not following back". If that list is empty, it opens on everyone in the file
- **Switch lists**: On a phone, tap another list in the row of lists, or "All lists" to see all of them. On a computer, use the side menu
- **View all accounts**: Choose "Everyone in this file"
- **Search**: Type usernames to find specific accounts
- **Click profiles**: Open Instagram profiles in new tabs

![Explore your results](/docs/assets/analysis-result.png){: width="1024" height="640" loading="lazy" decoding="async"}
*Full interface with filtering, search, and detailed account information*

## Understanding the results

### Account badges
A row does not repeat the badges that the open list already tells you.

- **Following**: Accounts you follow
- **Followers**: Accounts that follow you
- **Mutuals**: Accounts that follow each other
- **Not following back**: You follow them, they don't follow you
- **Not followed back**: They follow you, you don't follow them
- **Close friend**: Marked as close friends in Instagram
- **Pending request**: Follow requests you sent that have no answer yet
- **Restricted**: Accounts you've restricted
- **Unfollowed by you**: Accounts you unfollowed recently

### Statistics
- **Total accounts**: Every account in your file, counted once
- **List counts**: Number of accounts in each list
- **Search results**: Matches out of the accounts in the list, such as "12 of 150"

## Advanced features

### Filtering
- **One list**: Choose a list, such as "Not following back", to see only those accounts
- **Multiple filters**: Press "Combine filters" and pick several badges. It is in the side menu on a computer and under "All lists" on a phone
- **Remove a filter**: When several are combined, press its badge under the heading
- **Everyone again**: Choose "Everyone in this file"
- **Ready-made lists**: Buttons under the open list, such as "Over 3 years" under "Not following back". The number on each is free. One with up to 30 accounts opens whole; a longer one shows the first 3 names, and Pro opens the rest

### Search
- **Real-time search**: Results update as you type
- **Case insensitive**: Works with any capitalization
- **Partial matches**: Find accounts with partial usernames
- **The open list**: Search looks in the list you have open. If nothing matches there, the page offers the matches in the whole file
- **Clear search**: Click the X to clear search results

### Sorting
- **By username**: Alphabetical order, A to Z by default. The sort button also offers Z to A
- **By follow date (Pro)**: Oldest or newest first, by the date shown in the row. Accounts without a date come last. Offered when the open list has dates

## Tips for best results

### Data quality
- **Use recent exports**: Download fresh data for accurate results
- **Complete data**: Set Date range to "All time" when you request the export
- **Either format**: JSON and HTML exports are both read, so you can leave the format as it is

### Performance
- **Close other tabs**: Free up memory for better performance
- **Use desktop**: Better performance for large accounts (10k+ followers)
- **Be patient**: Large exports may take 5-10 seconds to process

### Privacy
- **Keep data secure**: Don't share your ZIP file with others
- **Delete when done**: Remove the ZIP file after analysis
- **Use a normal window**: Private browsing can limit the storage the app needs, and your results disappear when you close it

## Troubleshooting

### Common issues
- **"No Follower Data Found"**: Check that you selected "Followers and following" when creating the export
- **Slow processing**: Close other browser tabs and use desktop browser
- **Missing accounts**: Instagram may split large follower lists into multiple files

### Getting help
- **FAQ**: Check [Frequently Asked Questions](/docs/faq)
- **Issues**: Report bugs on [GitHub Issues](https://github.com/ignromanov/safe-unfollow/issues)
- **Discussions**: Ask questions in [GitHub Discussions](https://github.com/ignromanov/safe-unfollow/discussions)

## Privacy & security

### Your data
- **Your Instagram export never leaves your browser**: all processing happens there
- **Local storage only**: Data stored in IndexedDB (browser-local)
- **Optional analytics**: Usage and traffic stats via Umami and pageview-only Google Analytics 4 (one-click opt-out in the footer)
- **Open source**: You can review the code yourself

### Best practices
- **Secure storage**: Keep your ZIP file in a secure location
- **Regular cleanup**: Delete old exports when no longer needed
- **Browser security**: Use an up-to-date browser

**More details**: See [Privacy Policy](/docs/privacy)

## What's next?

### Already live {: #already-live-v150}
- **PWA Support**: Install as an app from the browser menu
- **10 Languages**: EN, ES, RU, DE, PT, TR, ID, JA, AR (RTL), FR
- **3-way Theme**: Light / Dark / System
- **1M+ Accounts**: Filtering stays interactive as the list grows — built and unit-tested at 1M accounts
- **File Export**: A free sample of the first 10 accounts in any format, then Pro (a one-time payment for 30 days or a year) for the full list as a readable report, CSV or JSON

### Upcoming features
- **Historical Tracking**: Compare multiple exports

**Full roadmap**: See [Project Roadmap](/docs/roadmap)

### Contributing
- **Report bugs**: Help improve the tool
- **Suggest features**: Share your ideas
- **Contribute code**: Help develop new features

**How to contribute**: See [CONTRIBUTING.md](https://github.com/ignromanov/safe-unfollow/blob/main/CONTRIBUTING.md)

---

*This user guide is designed to help you get the most out of SafeUnfollow. For technical details, see [Technical Specification](/docs/tech-spec).*
