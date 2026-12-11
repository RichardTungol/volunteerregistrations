/**
 * CodePath Volunteer Registration — Google Sheet backend.
 *
 * SETUP
 * 1. Create a new Google Sheet (or open the one you want submissions in).
 * 2. Extensions ▸ Apps Script.
 * 3. Delete the placeholder code in Code.gs and paste this file's contents.
 * 4. Deploy ▸ New deployment ▸ select type "Web app".
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 5. Click Deploy, authorize when prompted, and copy the Web app URL.
 * 6. Paste that URL into SHEET_WEB_APP_URL near the top of js/register.js.
 *
 * Every submission lands as a new row in a sheet named "Registrations"
 * (created automatically on first submit) with a header row.
 *
 * LIVE CONTENT FROM "Page 1"
 * The site polls this same web app (GET ?action=content) to pull the
 * welcome-screen headline, lede, and program cards from a tab named
 * "Page 1", laid out like this:
 *   A2 = headline                 B2 = lede paragraph
 *   Columns D..J, one per program/event:
 *     row 2 = status   (Open / Waitlist / Closed / Remove)
 *     row 3 = title
 *     row 4 = date range (e.g. "Mon, Oct 26 – Fri, Oct 30")
 *     row 5 = description
 *     row 6 = icon (optional — an emoji character, or a public image URL;
 *             leave blank to use the site's automatic icon)
 * "Remove" rows are dropped entirely; "Closed" rows still show on the
 * site but can't be selected; "Open"/"Waitlist" are selectable.
 */

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Registrations');
    if (!sheet) {
      sheet = ss.insertSheet('Registrations');
      sheet.appendRow([
        'Submitted at', 'First name', 'Last name', 'Email',
        'Program(s)', 'Slots (by program)',
        'Zoom access', 'Zoom alternative'
      ]);
      sheet.setFrozenRows(1);
    }

    var data = JSON.parse(e.postData.contents);
    var programs = data.programs || [];
    var slots = data.slots || {};

    var slotsText = programs.map(function (key) {
      return key + ': ' + ((slots[key] || []).join(', ') || '—');
    }).join(' | ');

    sheet.appendRow([
      data.submittedAt || new Date().toISOString(),
      data.firstName || '',
      data.lastName || '',
      data.email || '',
      programs.join(', '),
      slotsText,
      data.zoom || '',
      data.zoomAlt || ''
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);

  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'content') {
    return getPageContent_();
  }
  return ContentService.createTextOutput('CodePath volunteer registration endpoint is live.');
}

/** Reads the "Page 1" tab and returns the welcome screen's live content as JSON. */
function getPageContent_() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Page 1');
    if (!sheet) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: "No tab named 'Page 1' was found." }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var headline = String(sheet.getRange('A2').getValue() || '').trim();
    var lede = String(sheet.getRange('B2').getValue() || '').trim();

    // D2:J6 — 5 rows (status, title, date, description, icon) x 7 columns (D..J).
    var grid = sheet.getRange(2, 4, 5, 7).getValues();
    var statusRow = grid[0], titleRow = grid[1], dateRow = grid[2], descRow = grid[3], iconRow = grid[4];

    var usedKeys = {};
    var programs = [];
    for (var col = 0; col < 7; col++) {
      var title = String(titleRow[col] || '').trim();
      if (!title) continue; // empty column — not in use

      var status = String(statusRow[col] || 'Open').trim();
      if (status.toLowerCase() === 'remove') continue; // hidden entirely

      var key = slugify_(title);
      if (!key) key = 'program-' + col;
      if (usedKeys[key]) key = key + '-' + col; // keep keys unique if titles collide
      usedKeys[key] = true;

      programs.push({
        key: key,
        status: status,
        title: title,
        date: String(dateRow[col] || '').trim(),
        description: String(descRow[col] || '').trim(),
        icon: String(iconRow[col] || '').trim()
      });
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, headline: headline, lede: lede, programs: programs }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function slugify_(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
