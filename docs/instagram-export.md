---
layout: default
title: "Instagram Data Export: ZIP Guide, followers_1.html and .json"
description: "How to request your Instagram data export as a ZIP, and what followers_1.html, followers_1.json and recently_unfollowed_profiles hold. JSON and HTML both work."
permalink: /instagram-export/
last_updated: 2026-12-20
---

# How to Download Your Instagram Data as a ZIP (JSON or HTML)

[SafeUnfollow](https://safeunfollow.app) reads the Instagram data export in both formats, JSON and HTML. This guide covers two readers.

- **You already have the ZIP**, or a file from it such as `followers_1.html`: read [what the files are](#already-have-followers_1html-or-followers_1json), then [upload the ZIP](https://safeunfollow.app/upload) exactly as Instagram sent it.
- **You have not requested it yet**: follow the five steps below. The one that matters most is to **set Date range to "All time"**. Instagram picks "Last year" for you, and older followers are left out.

## Quick Steps

1. **Open "Export your information"** in the Instagram app: Profile › ☰ › Meta Account (or Accounts Center) › Your information and permissions › Export your information. On a computer, use [this link](https://accountscenter.instagram.com/info_and_permissions/dyi/?entry_point=app_settings)
2. **Create an export**: Create export › Instagram › Export to device
3. **Set Date range to "All time"** and leave the other settings as they are
4. **Press "Start export"**. In a few minutes to a few hours the file appears under **Available downloads** on the same page and stays there for 4 days
5. **Upload the ZIP** to [SafeUnfollow](https://safeunfollow.app/upload)

---

## Already Have followers_1.html or followers_1.json?

These files are your follower list, as Instagram exported it. You will find them inside the ZIP in this folder:

```
connections/followers_and_following/
```

- **`followers_1.html`** opens in any browser and lists the accounts that follow you, with the date each one followed. A large account gets several files: `followers_2.html`, `followers_3.html` and so on.
- **`following.html`** sits next to it and lists the accounts you follow.
- **`.json`** files hold the same lists in a format meant for programs instead of people.

To see who is in one list and missing from the other, `following` has to be checked against every `followers_` file. SafeUnfollow does that comparison for you. [Upload the whole ZIP](https://safeunfollow.app/upload) and it reads every list inside, in your browser.

**Can't find a `connections` folder?** Search the ZIP for `followers_1` first. Some exports put the folder elsewhere, and SafeUnfollow finds the files by name wherever they sit. If there is no `followers_1` file at all, the export was made without "Followers and following": request a new one and leave all information selected.

### Does the export show who unfollowed you?

Instagram exports no list of people who unfollowed you. The export shows who follows you today. An account that unfollowed you, and that you still follow, is missing from `followers_1`, so SafeUnfollow lists it under **Not following back**.

`recently_unfollowed_profiles` is a different list. It holds the accounts **you** unfollowed recently, as Instagram recorded them.

---

## JSON vs HTML: Why Format Matters

Both formats work, so you can leave the format Instagram picks, which is HTML. SafeUnfollow reads JSON directly and HTML through a built-in converter. If an HTML export cannot be read, request the export again with Format set to JSON.

### Comparison Table

| Feature | JSON Format | HTML Format |
|---------|---------------|----------------|
| **Works with tracker** | Yes — read directly | Usually — read via a built-in converter |
| **File contents** | `.json` files with structured data | `.html` files for browser viewing |
| **Data structure** | Machine-readable arrays and objects | Human-readable web pages |
| **File size** | Smaller (1-5 MB typical) | Larger (includes styling/markup) |
| **Processing** | Read directly | Converted first; may fail on unusual exports |

### How to Tell Which Format You Have

**JSON format**: inside the ZIP you'll see files like:
```
connections/followers_and_following/following.json
connections/followers_and_following/followers_1.json
```

**HTML format**: inside the ZIP you'll see files like:
```
connections/followers_and_following/following.html
connections/followers_and_following/followers_1.html
```

> **Already downloaded HTML?** Upload it: the tracker reads HTML exports too. If it cannot find your follower lists inside, request the export again with two changes: Format › JSON and Date range › All time. Leave the rest as it is.

---

## Detailed Instructions

### Step 1: Open "Export your information"
- In the Instagram app: Profile › ☰ › Meta Account (or Accounts Center) › Your information and permissions › Export your information
- Some accounts show **Meta Account** in the settings, others still show **Accounts Center**. Both lead to the same page
- On a computer, open [Export your information](https://accountscenter.instagram.com/info_and_permissions/dyi/?entry_point=app_settings) and log in to Instagram if asked

### Step 2: Create an Export
- Press **Create export**, choose your Instagram profile, then **Export to device**

### Step 3: Set Date Range to "All time"

> **This is the step that matters most.** Instagram picks "Last year", and followers older than that are left out of the file.

- Open **Date range**, choose **All time** and save
- Leave the other settings as they are. The export then holds more than your follower lists; SafeUnfollow opens only the lists it needs and does not open your messages or photos

### Step 4: Start the Export
- Press **Start export**. Instagram prepares the file in a few minutes to a few hours
- Find it in the same place: Export your information › Available downloads › Download. It stays there for 4 days
- Instagram asks for your password before the download. That is its own check, and SafeUnfollow never sees it
- Instagram also sends an email. It leads to the same page, so you don't need to wait for it

### Step 5: Upload the ZIP
- Go to [safeunfollow.app/upload](https://safeunfollow.app/upload) and select the ZIP, without unpacking it
- If Instagram lists more than one file to download, upload them one by one
- The analysis runs in your browser

---

## File Structure Inside the ZIP

The Instagram data export ZIP contains a specific folder structure. SafeUnfollow looks for files at these paths:

```
your-instagram-export.zip
└── connections/
    └── followers_and_following/
        ├── following.json          ← Who you follow
        ├── followers_1.json        ← Your followers (part 1)
        ├── followers_2.json        ← Your followers (part 2, if many)
        ├── followers_3.json        ← (additional parts as needed)
        ├── close_friends.json      ← Close friends list (optional)
        ├── pending_follow_requests.json  ← Pending requests (optional)
        ├── recently_unfollowed_profiles.json  ← Recent unfollows (optional)
        └── restricted_profiles.json     ← Restricted accounts (optional)
```

### What Each File Contains

The examples below follow the shape of a real export Meta produced on 2026-08-11. Only the usernames are replaced.

**`following.json`** lists the accounts you follow. The list sits under the key `relationships_following`, and each username is in `title`:
```json
{
  "relationships_following": [
    {
      "title": "user001",
      "string_list_data": [
        {
          "href": "https://www.instagram.com/_u/user001",
          "timestamp": 1786415560
        }
      ]
    }
  ]
}
```

**`followers_1.json`** lists your followers. It has no wrapping key: the file is a bare array, and each username is in `string_list_data[].value`, while `title` is empty:
```json
[
  {
    "title": "",
    "media_list_data": [],
    "string_list_data": [
      {
        "href": "https://www.instagram.com/user002",
        "value": "user002",
        "timestamp": 1785625582
      }
    ]
  }
]
```

### Field reference

| Field | What it holds |
|---|---|
| `title` | The username in `following.json`. Empty in `followers_1.json` |
| `string_list_data[].value` | The username in `followers_1.json`. Absent from `following.json` |
| `string_list_data[].href` | The profile link. `following.json` writes it as `instagram.com/_u/NAME`, `followers_1.json` as `instagram.com/NAME` |
| `string_list_data[].timestamp` | When the follow happened, in Unix seconds (UTC). `1785625582` is 1 August 2026 |
| `media_list_data` | Empty in `followers_1.json`. `following.json` leaves it out |

The HTML export carries the same records as text. `followers_1.html` shows the account above as `user002` followed by `Aug 01, 2026 3:06 pm`. The time of day is in a time zone the file does not name, so take dates from the JSON when the hour matters.

Instagram changes these shapes without notice. `following.json` moved the username from `value` to `title` in January 2026, while `followers_1.json` kept it in `value`. In the August 2026 export some other files moved to a third shape, `label_values`, whose labels are written in the language of the export. SafeUnfollow reads each of these shapes in the files where the 2026 exports use it.

An HTML export holds the same files with `.html` in place of `.json` (`followers_1.html`, `pending_follow_requests.html`), and SafeUnfollow reads those too.

### File reference

| File (`.json` or `.html`) | What it holds |
|---|---|
| `followers_1`, `followers_2`, … | The accounts that follow you. A large account is split across several numbered files, and SafeUnfollow reads them together |
| `following` | The accounts you follow |
| `pending_follow_requests` | Follow requests you sent that have not been accepted. Instagram's app has no screen for them |
| `recently_unfollowed_profiles` | Accounts you unfollowed recently, as Instagram recorded them |
| `close_friends` | Your Close Friends list |
| `restricted_profiles` | Accounts you restricted |

SafeUnfollow extracts the usernames and the dates the export recorded, then compares the lists:
- **Not following back**: accounts you follow that are missing from your followers
- **Mutuals**: accounts that appear in both lists
- **Unfollowed by you**: read from `recently_unfollowed_profiles`, never inferred

### If Your Structure Differs

If your archive has a different folder structure, the tracker will try to locate files by name anywhere in the ZIP. You can also use the [sample data demo](https://safeunfollow.app/sample) to test the app.

---

## Common Errors and Solutions

### "We couldn't read this export" (HTML) Error
**Problem**: This is an HTML export, and the tracker could not find your follower lists inside it.
**Solution**: Request the export again with two changes: Format › JSON and Date range › All time. Leave the rest as it is.

### "No Data Found" Error
**Problem**: The ZIP doesn't contain follower/following data files.
**Solutions**:
1. Request the export again: leave all information selected and set Date range to "All time"
2. Verify the ZIP contains `connections/followers_and_following/` folder

### "Not an Instagram Export" Error
**Problem**: The uploaded file isn't from Instagram's official data export.
**Solution**: Use the [Meta Accounts Center](https://accountscenter.instagram.com/) to request your data. Don't upload random ZIP files or exports from third-party apps.

### "File Too Large" Error
**Problem**: Your browser could not open the export, because it is too large for this device.
**Solution**: Ask Instagram for a smaller file: Export your information › Create export › Instagram › Export to device › Customize information › only **"Followers and following"** › Date range: All time. Or open the ZIP you have on a computer.

### File Size Expectations

| What You Selected | Expected Size | Processing Time |
|-------------------|---------------|-----------------|
| Followers and Following only | 1-5 MB | Under 5 seconds |
| All data (everything) | 50-500+ MB | 10-60 seconds |

### Processing Time by Account Size

| Account Size | Filter Speed | Search Speed |
|-------------|-------------|-------------|
| Under 1,000 followers | < 1ms | < 1ms |
| 1,000-10,000 followers | ~2ms | < 1ms |
| 10,000-100,000 followers | ~3ms | ~1ms |
| 100,000-1,000,000+ followers | ~5ms | ~2ms |

⚠️ Filter speed and search speed are design targets, not measurements — no benchmark harness
exists in this repo, and the only 1M-scale test mocks IndexedDB entirely and asserts a 500ms
ceiling.

One end-to-end figure is measured: SafeUnfollow was tested on a synthetic export of 1,000,000
accounts, about 21 seconds from choosing the file to results, in desktop Chrome (November 2026).
That was one desktop run, and no phone has been tested at that size.

---

## Privacy and Security

Your Instagram data export contains personal information. Here's how we handle it:

- **100% local processing** — Your ZIP file is analyzed entirely in your browser
- **Never sent to a server** — your export is read in your browser and stays there
- **No login required** — We never ask for your Instagram password
- **Your export stays out of ads and analytics** — the site shows Google ads and runs analytics that record page views and your export's account count and size, never a username; you can switch analytics off in the footer, and your ZIP reaches neither
- **Open source** — [View the code on GitHub](https://github.com/ignromanov/safe-unfollow)

> Keep your ZIP file secure and don't share it with others. Delete it after analysis if you prefer.

---

## Ready to Analyze?

1. **Already have your ZIP (JSON or HTML)?** → [Upload it now](https://safeunfollow.app/upload)
2. **Need help downloading?** → [Follow our step-by-step guide](https://safeunfollow.app/upload?guide=1)
3. **Want to try first?** → [Load sample data](https://safeunfollow.app/sample)
