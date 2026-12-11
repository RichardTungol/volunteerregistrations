# CodePath Volunteer Registration

A step-by-step ("one question per screen") volunteer registration form for
CodePath's Fall 2026 Resume Review Week and Mentorship Week programs, styled
to CodePath's brand (Space Mono / Poppins, Navy / Kelly Green / Periwinkle).

No build step — it's plain HTML, CSS and JS, so it runs as static files
anywhere, including GitHub Pages.

## Project structure

```
index.html        the page itself (all 9 screens)
css/styles.css     design tokens + all styling
js/register.js     step logic, validation, slot data, submission
gas/Code.gs         Google Apps Script backend (receives submissions)
```

## 1. Wire up the Google Sheet backend

1. Create a new Google Sheet (this is where registrations will land).
2. **Extensions ▸ Apps Script.**
3. Delete the placeholder code and paste in the contents of `gas/Code.gs`.
4. **Deploy ▸ New deployment ▸** type **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy**, authorize the script when prompted, and copy the
   **Web app URL** it gives you.
6. Open `js/register.js` and paste that URL into the `SHEET_WEB_APP_URL`
   constant near the top of the file.

Until that URL is filled in, the form still works end-to-end — it just logs
the submission to the browser console instead of saving it anywhere, which
is handy for testing.

## 2. Deploy to GitHub Pages

```bash
# from inside this folder
git init
git add .
git commit -m "Initial volunteer registration page"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

Then in the repo on GitHub: **Settings ▸ Pages ▸ Source: Deploy from a
branch ▸ Branch: main, folder: / (root) ▸ Save.**

GitHub will publish it at `https://<your-username>.github.io/<your-repo>/`
within a minute or two.

## Known placeholders to double-check before going live

- **Time slots**: the exact slot list for Friday of Resume Review Week and
  all of Mentorship Week was extrapolated from the pattern of the days that
  were confirmed (Mon–Thu of Resume Review Week). Edit the `PROGRAMS` object
  at the top of `js/register.js` with the real dates/times.
- **Email field**: added as step 4 (the source form didn't collect one) so
  the Sheet has a way to contact volunteers.
