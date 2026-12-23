---
title: 'Fix Instagram Upload Errors: JSON, HTML and Wrong File'
description: 'Solve common Instagram data upload errors. Fix JSON vs HTML format issues, wrong file structure, and missing follower data step by step.'
last_updated: 2026-12-22
---

# Troubleshooting Guide

Find the error by the name the app shows, then follow the steps under it. If you have no export yet, start with the [export guide](/docs/instagram-export).

## Common issues & solutions

### Upload issues

#### "No Follower Data Found" or "Incomplete Export" {: #no-data-found-error}
**Problem**: The app opened your ZIP file but did not find your follower lists in it.

**Solutions**:
1. **Keep the format you have**: Upload the file you already have first: both JSON and HTML are read. If the app says it could not read an HTML export, request it again with Format set to JSON.
2. **Check what was exported**: The export needs "Followers and following". Leave all information selected when you request it
3. **Check file structure**: Your ZIP should contain files like:
   ```
   connections/followers_and_following/
   ├── following.json
   ├── followers_1.json
   └── followers_2.json (if you have many followers)
   ```
4. **Try sample data**: Open the [sample](https://safeunfollow.app/sample) to test if the app works
5. **Request a new export**: Leave all information selected and set Date range to "All time"

#### "Not a ZIP File" {: #invalid-file-format-error}
**Problem**: The app rejects the file you chose.

**Solutions**:
1. **Choose the `.zip` itself**: A folder, or a single `.html` or `.json` file from it, will not work
2. **Download it again**: In Instagram, open Export your information › Available downloads › Download. The file stays there for 4 days

#### Upload takes too long
**Problem**: The upload process seems to hang or take forever.

**Solutions**:
1. **Check file size**: Large files (20k+ accounts) may take 5-10 seconds
2. **Close other tabs**: Free up browser memory
3. **Use desktop browser**: Mobile browsers may be slower
4. **Check internet connection**: Ensure stable connection for initial page load

### Processing issues

#### Slow processing
**Problem**: The app takes a long time to process your data.

**Solutions**:
1. **Account size**: Large accounts (10k+ followers) naturally take longer
2. **Browser performance**: Use Chrome or Firefox for best performance
3. **Close other tabs**: Free up memory and CPU resources
4. **Wait patiently**: Processing 50k accounts can take up to 10 seconds

#### "File Too Large" or "Processing Crashed" {: #out-of-memory-error}
**Problem**: The export is too large for this device, or the browser ran out of memory.

**Solutions**:
1. **Close other tabs**: Free up browser memory
2. **Restart browser**: Clear memory and try again
3. **Use desktop**: Desktop browsers have more memory
4. **Ask for a smaller file**: In Instagram, choose Create export › Instagram › Export to device › Customize information › only "Followers and following" › Date range: All time. A shorter date range would leave older followers out

#### Incomplete results
**Problem**: Some accounts are missing from the results.

**Solutions**:
1. **Check export completeness**: Ensure you selected "All time" date range
2. **Verify file structure**: Check that all follower files are present
3. **Account status**: Some accounts may have been deleted or made private
4. **Export timing**: The data is a snapshot from when you requested it

### Display issues

#### Accounts not showing
**Problem**: Expected accounts don't appear in the results.

**Solutions**:
1. **Check filters**: Ensure no filters are hiding the accounts
2. **Clear search**: Make sure search box is empty
3. **Check all badges**: Look in different badge categories
4. **Account status**: Accounts may be in different categories than expected

#### Incorrect counts
**Problem**: The numbers don't match what you see in Instagram.

**Solutions**:
1. **Export timing**: Instagram data changes constantly
2. **Account changes**: Accounts may have been deleted or made private
3. **Data snapshot**: The export shows the state when you requested it
4. **Instagram updates**: Live Instagram data may differ from export

#### UI not loading properly
**Problem**: The interface doesn't display correctly.

**Solutions**:
1. **Refresh page**: Try reloading the page
2. **Clear cached files only**: Clearing cookies and site data also deletes your saved results, cleanup marks and Pro activation in this browser
3. **Try different browser**: Test in Chrome, Firefox, or Safari
4. **Check JavaScript**: Ensure JavaScript is enabled
5. **Disable extensions**: Try disabling browser extensions

### Browser-specific issues

#### Chrome issues
**Problem**: App doesn't work properly in Chrome.

**Solutions**:
1. **Update Chrome**: Ensure you're using Chrome 90+
2. **Clear cached files**: Keep cookies and site data, or your saved results are deleted
3. **Disable extensions**: Turn them off and reload the page
4. **Check settings**: Ensure JavaScript is enabled

#### Firefox issues
**Problem**: App doesn't work properly in Firefox.

**Solutions**:
1. **Update Firefox**: Ensure you're using Firefox 88+
2. **Clear cached files**: Keep cookies and site data, or your saved results are deleted
3. **Disable extensions**: Turn them off and reload the page
4. **Check settings**: Ensure JavaScript is enabled

#### Safari issues
**Problem**: App doesn't work properly in Safari.

**Solutions**:
1. **Update Safari**: Ensure you're using Safari 14+
2. **Check settings**: Ensure JavaScript is enabled
3. **Try another browser**: If it works there, please report the Safari problem

#### Mobile browser issues
**Problem**: App doesn't work well on mobile.

**Solutions**:
1. **Update the browser**: Use a current version of Safari or Chrome
2. **Free up memory**: Close other apps and tabs
3. **Use a computer for a very large export**: It has more memory than a phone

### Data issues

#### Missing follower files
**Problem**: Some follower files are missing from the export.

**Solutions**:
1. **Check export settings**: Ensure you selected "All time" date range
2. **Re-request export**: Request a new export from Instagram
3. **Contact Instagram**: If files are consistently missing
4. **Check file names**: Instagram may use different naming conventions

#### Corrupted data
**Problem**: The app shows errors when processing data.

**Solutions**:
1. **Re-download**: Get a fresh export from Instagram
2. **Check file integrity**: Ensure the ZIP file isn't corrupted
3. **Try different browser**: Test in another browser
4. **Report issue**: File a bug report with details

#### Unexpected data format
**Problem**: The app can't parse your data format.

**Solutions**:
1. **Try JSON**: Request the export again with Format set to JSON and Date range set to "All time"
2. **Leave the rest as it is**: The export needs your follower lists, and they are included by default
3. **Upload the original ZIP**: Do not unpack or rename the files inside
4. **Report issue**: File a bug report. Describe the problem and do not attach your export, because reports are public

## Getting help

### When to report issues
Report issues if:
- The app crashes or shows errors
- Data is clearly incorrect
- The interface doesn't work properly
- You've tried all troubleshooting steps

### How to report issues
1. **GitHub Issues**: [Create an issue](https://github.com/ignromanov/safe-unfollow/issues)
2. **Include details**:
   - Browser and version
   - Operating system
   - Steps to reproduce
   - Expected vs actual behavior
   - Screenshots if helpful

### What information to include
- **Browser**: Chrome 95, Firefox 94, etc.
- **OS**: Windows 11, macOS 12, etc.
- **Account size**: Approximate number of followers/following
- **Error messages**: Exact error text
- **Steps**: What you did before the issue occurred

### Community support
- **GitHub Discussions**: [Ask questions](https://github.com/ignromanov/safe-unfollow/discussions)
- **FAQ**: Check [Frequently Asked Questions](/docs/faq)
- **User Guide**: See [User Guide](/docs/user-guide)

## Prevention tips

### Best practices
1. **Use recent exports**: Download fresh data for accurate results
2. **Complete data**: Set Date range to "All time" when you request the export
3. **Either format**: JSON and HTML exports are both read, so you can leave the format as it is
4. **Close other tabs**: Free up memory for better performance

### Regular maintenance
1. **Update browser**: Keep your browser updated
2. **Check extensions**: Disable problematic extensions
3. **Monitor memory**: Close unused tabs and applications

---

*This troubleshooting guide is regularly updated based on user feedback and common issues. If you don't find your issue here, please report it so we can help you and improve the guide.*
