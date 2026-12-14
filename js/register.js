/* ==========================================================================
   CodePath Volunteer Registration — stepper logic
   Vanilla JS, no build step, no dependencies. Safe to open as a plain file.

   The flow is driven by a single "Questions" sheet tab (columns A–Q, see
   gas/Code.gs for the full schema) plus "Page 1" (welcome content and, per
   program, its own time-slot screen content), "Volunteer Data" (returning-
   volunteer lookup) and "Ending Screen 1/2/3" (terminal screens).
   ========================================================================== */
(function () {
  "use strict";

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var LINKEDIN_RE = /^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\/.+/i;

  /* ------------------------------------------------------------------ */
  /* Backend: paste your deployed Google Apps Script web app URL here    */
  /* (see gas/Code.gs for the script + deploy steps). Left empty, the     */
  /* form still works end-to-end but only logs locally — handy for       */
  /* previewing before the Sheet is wired up.                            */
  /* ------------------------------------------------------------------ */
  var SHEET_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbwzkoeZXOeKweg1RazjBV98vYuYXMxnYCfU8qyG3sZMjdlROu4GcbGIS6sMXm9xo-4V/exec";

  /* ------------------------------------------------------------------ */
  /* Question columns A–Q: fixed type + branching, live text from sheet  */
  /* ------------------------------------------------------------------ */

  var QTYPE = {
    A: "single", B: "single", C: "email", D: "text", E: "text",
    F: "dropdown", G: "text", H: "single", I: "text", J: "linkedin",
    K: "single", L: "text", M: "single", N: "single", O: "text", P: "multi", Q: "single",
    R: "single"
  };

  var MASTER_SEQUENCE = ["qA", "qB", "qC", "qD", "qE", "qF", "qG", "qH", "qI", "qJ", "qK", "qL", "qM",
    "qR", "slots", "slotreview", "qN", "qO", "qP", "qQ"];

  var QUESTIONS = {}; // filled by applySheetData() from gas/Code.gs's `questions` object
  var DEFAULT_QUESTIONS = {
    A: { question: "Have you volunteered with CodePath before?", note: "", options: ["This is my first time volunteering.", "Yes, I have participated in a resume or interview prep event."] },
    B: { question: "Are you based in the United States?", note: "", options: ["Yes", "No"] },
    C: { question: "What is your email address?", note: "We'll use this to check for a previous volunteer profile.", options: [] },
    D: { question: "What's your first name?", note: "", options: [] },
    E: { question: "What's your last name?", note: "", options: [] },
    F: { question: "What is the name of your current or most recent employer?", note: "", options: ["Capital One", "Other"] },
    G: { question: "Please specify your company.", note: "", options: [] },
    H: { question: "Would you like to be matched with a Capital One–sponsored session?", note: "", options: ["Yes", "No"] },
    I: { question: "What's your job title?", note: "", options: [] },
    J: { question: "What's your LinkedIn profile URL?", note: "", options: [] },
    K: { question: "Are you a CodePath alum?", note: "", options: ["Yes", "No", "Not sure"] },
    L: { question: "What city and state (or country) are you located in?", note: "", options: [] },
    M: { question: "What is your ethnicity?", note: "", options: ["Asian", "Black or African American", "Hispanic or Latino/a/x", "White", "Native American or Alaska Native", "Native Hawaiian or Pacific Islander", "Two or more races", "Prefer to self-describe", "Prefer not to say"] },
    N: { question: "Will you be able to access Zoom during your sessions?", note: "", options: ["Yes, I can access Zoom", "No, I'll provide an alternative"] },
    O: { question: "Please share a link to your personal meeting room.", note: "", options: [] },
    P: { question: "How did you hear about our volunteer program?", note: "Select all that apply.", options: ["CodePath email", "A colleague", "Social media", "Not listed"] },
    Q: { question: "Do you agree to the CodePath Volunteer Code of Conduct?", note: "", options: ["Yes, I agree", "No"] },
    R: { question: "What is your gender?", note: "", options: ["Woman", "Man", "Non-binary", "Prefer to self-describe", "Prefer not to say"] }
  };

  /* ------------------------------------------------------------------ */
  /* Data: programs (welcome cards + per-program time-slot screens)       */
  /* ------------------------------------------------------------------ */

  var PROGRAMS = {}; // populated by applyProgramList() from Page 1 content
  var SLOT_MAX = 3;

  // Fallback body copy for the availability screen, used only if a program
  // is missing from PROGRAMS entirely (shouldn't normally happen). Ordinary
  // per-program copy comes from Page 1 row 8 via program.slotNote instead.
  var DEFAULT_SLOT_NOTE = "Please select the time(s) you're available to volunteer. You can commit to a minimum of one hour and a maximum of three hours throughout the week. Times are listed in PT first, followed by ET. Please select only the timeslots you can commit to.\n\nWhat happens next?\nWe'll send calendar holds for your selected timeslot(s). Approximately one week before the event, you'll receive your student match details and preparation instructions. Please double-check your selection.";

  var DEFAULT_PROGRAM_LIST = [
    {
      key: "resume", status: "Open", title: "Resume Review Week", date: "Mon, Oct 26 – Fri, Oct 30",
      description: "A one-hour commitment to meet two students (30 minutes each) and give feedback on their resumes. CodePath provides checklists and feedback guides.",
      slotNote: "Please select the time(s) you're available to volunteer during Resume Review Week. You can commit to a minimum of one hour (two student reviews) and a maximum of three hours (up to six student reviews) throughout the week. Times are listed in PT first, followed by ET. Please select only the timeslots you can commit to.\n\nWhat happens next?\nWe'll send calendar holds for your selected timeslot(s). Approximately one week before the event, you'll receive your student match details and preparation instructions. Please double-check your selection.",
      slotOptions: ["Mon, Oct 26 · 11am–12pm PT / 2–3pm ET", "Tue, Oct 27 · 9–10am PT / 12–1pm ET", "Wed, Oct 28 · 11am–12pm PT / 2–3pm ET", "Thu, Oct 29 · 12–1pm PT / 3–4pm ET", "Fri, Oct 30 · 2–3pm PT / 5–6pm ET"]
    },
    {
      key: "mentorship", status: "Open", title: "Mentorship Week", date: "Mon, Nov 2 – Fri, Nov 6",
      description: "A one-hour commitment to meet two students (30 minutes each) for informal career conversations. We provide a guide to help structure each session.",
      slotNote: "Please select the time(s) you're available to volunteer during Mentorship Week. You can commit to a minimum of one hour (two student conversations) and a maximum of three hours (up to six student conversations) throughout the week. Times are listed in PT first, followed by ET. Please select only the timeslots you can commit to.\n\nWhat happens next?\nWe'll send calendar holds for your selected timeslot(s). Approximately one week before the event, you'll receive your student match details and preparation instructions. Please double-check your selection.",
      slotOptions: ["Mon, Nov 2 · 11am–12pm PT / 2–3pm ET", "Tue, Nov 3 · 9–10am PT / 12–1pm ET", "Wed, Nov 4 · 11am–12pm PT / 2–3pm ET", "Thu, Nov 5 · 12–1pm PT / 3–4pm ET", "Fri, Nov 6 · 2–3pm PT / 5–6pm ET"]
    }
  ];

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */

  function freshState() {
    return {
      programs: [],          // ["resume", "mentorship"]
      isFirstTime: null,     // true | false | null (not yet answered)
      answers: {},           // { A: "...", B: "...", ..., P: ["...","..."] }
      companyFinal: "",      // F's answer, or G's free-text when F === "Other"
      slots: {},             // { resume: ["Mon, Oct 26 · ...", ...], ... }
      matchedProfile: null   // { "Company Name": "...", ... } when a returning volunteer was matched
    };
  }

  var state = freshState();
  var currentNode = "welcome";
  var slotProgramIndex = 0;
  var editingSlotFromReview = false; // true after clicking "Edit" on a program's row in slotreview
  var DRAFT_KEY = "codepath-volunteer-draft-v2";

  /* ------------------------------------------------------------------ */
  /* DOM refs                                                            */
  /* ------------------------------------------------------------------ */

  var screens = {};
  document.querySelectorAll(".screen").forEach(function (el) {
    screens[el.getAttribute("data-screen")] = el;
  });
  var stepNav = document.querySelector(".step-nav");

  /* ------------------------------------------------------------------ */
  /* Draft persistence (per-viewer convenience only — never required)    */
  /* ------------------------------------------------------------------ */

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ state: state, currentNode: currentNode, slotProgramIndex: slotProgramIndex }));
    } catch (e) { /* storage unavailable — fine, just skip persistence */ }
  }

  function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ */
  /* Helpers                                                             */
  /* ------------------------------------------------------------------ */

  function escapeHtml(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Escapes plain sheet-provided text, then turns any http(s)/www. links or
  // bare email addresses in it into real, clickable anchors (web links open
  // in a new tab; emails become mailto: links) — used anywhere a question's
  // note or an ending screen's message might contain one (e.g. "Read the
  // full Code of Conduct at https://..." or "email volunteer@codepath.org").
  function linkify(str) {
    var escaped = escapeHtml(str);
    escaped = escaped.replace(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi, function (match) {
      return '<a href="mailto:' + match + '">' + match + '</a>';
    });
    return escaped.replace(/\b((?:https?:\/\/|www\.)[^\s<]+)/gi, function (match) {
      var trail = "";
      var trailMatch = match.match(/[)\].,;:!?]+$/);
      if (trailMatch) {
        trail = trailMatch[0];
        match = match.slice(0, match.length - trail.length);
      }
      var href = /^https?:\/\//i.test(match) ? match : "https://" + match;
      return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + match + '</a>' + trail;
    });
  }

  function setError(id, msg) {
    var el = document.getElementById(id);
    if (el) el.textContent = msg || "";
  }

  function isFirstTimeAnswer(value) {
    return String(value || "").trim().toLowerCase().indexOf("first time") > -1;
  }

  function isYesAnswer(value) {
    return String(value || "").trim().toLowerCase().indexOf("yes") === 0 ||
      String(value || "").trim().toLowerCase() === "yes";
  }

  function slugId(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "field";
  }

  /* ------------------------------------------------------------------ */
  /* Screen / node transitions                                          */
  /* ------------------------------------------------------------------ */

  function physicalFor(nodeId) {
    if (/^q[A-R]$/.test(nodeId)) return "q";
    return nodeId;
  }

  function focusFirstField(physicalName) {
    var screen = screens[physicalName];
    if (!screen) return;
    var field = screen.querySelector("input[type='text'], input[type='email']");
    if (field) { try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); } }
  }

  // Back-navigation history. Each entry remembers the node to return to and
  // the slot-program index that was active at the time (since several
  // different programs' time-slot screens all share the single "slots"
  // node id). skipHistoryPush is true for a step that has either already
  // recorded its own history entry (the per-program slot loop) or that IS
  // itself a "go back" step — either way, it must not push again.
  var navHistory = [];

  function goToNode(nodeId, skipHistoryPush) {
    if (!skipHistoryPush) {
      navHistory.push({ node: currentNode, slotProgramIndex: slotProgramIndex });
    }
    var newPhysical = physicalFor(nodeId);
    var oldPhysical = physicalFor(currentNode);
    if (newPhysical !== oldPhysical && screens[oldPhysical] && screens[newPhysical]) {
      screens[oldPhysical].classList.remove("is-active");
      screens[newPhysical].classList.add("is-active");
    }
    currentNode = nodeId;
    renderNode(nodeId);
    updateProgress();
    // Once a registration has gone through, there's nothing to step back
    // to (and clicking ↑ there, with navHistory already cleared, would do
    // nothing anyway) — hide the whole rail rather than show dead buttons.
    if (stepNav) stepNav.hidden = (nodeId === "ending1" || nodeId === "ending2" || nodeId === "ending3");
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    focusFirstField(newPhysical);
    saveDraft();
  }

  function goBack() {
    if (navHistory.length === 0) return;
    editingSlotFromReview = false; // stepping away cancels any in-progress single-program edit
    var entry = navHistory.pop();
    slotProgramIndex = entry.slotProgramIndex;
    goToNode(entry.node, true);
  }

  function renderNode(nodeId) {
    if (/^q([A-R])$/.test(nodeId)) { renderQuestionNode(RegExp.$1); return; }
    if (nodeId === "slots") { renderSlotsNode(); return; }
    if (nodeId === "slotreview") { renderSlotReview(); return; }
  }

  // The top-bar progress rail and step counter ("Start", "Almost done", ...)
  // have been removed from the page; this is kept as a no-op (rather than
  // deleted outright) so every existing call site (goToNode, boot) doesn't
  // need to change.
  function updateProgress() {}

  /* ------------------------------------------------------------------ */
  /* Generic question screen (columns A–Q)                                */
  /* ------------------------------------------------------------------ */

  var qBadgeEl = document.getElementById("q-badge");
  var qTitleEl = document.getElementById("q-title");
  var qSubEl = document.getElementById("q-sub");
  var qBodyEl = document.getElementById("q-body");
  var qNextBtn = document.getElementById("q-next-btn");
  var qLinkedinSkip = document.getElementById("q-linkedin-skip");

  function questionData(letter) {
    return QUESTIONS[letter] || DEFAULT_QUESTIONS[letter] || { question: "Question " + letter, note: "", options: [] };
  }

  var EXCLUSIVE_OPTION_RE = /^not listed$/i;

  function renderChoiceList(container, name, options, selected, multi) {
    container.innerHTML = "";
    var list = document.createElement("div");
    list.className = "choice-list";
    list.setAttribute("role", multi ? "group" : "radiogroup");
    var inputs = [];
    options.forEach(function (opt, i) {
      var wrap = document.createElement("div");
      wrap.className = "choice";
      var input = document.createElement("input");
      input.type = multi ? "checkbox" : "radio";
      input.name = name;
      input.value = opt;
      input.id = name + "-" + i;
      var isSelected = multi ? (selected || []).indexOf(opt) > -1 : selected === opt;
      if (isSelected) input.checked = true;
      var label = document.createElement("label");
      label.setAttribute("for", input.id);
      label.innerHTML = '<span class="choice-mark">' + String.fromCharCode(65 + (i % 26)) + '</span>' +
        '<span class="choice-body"><span class="choice-title">' + escapeHtml(opt) + '</span></span>';
      wrap.appendChild(input);
      wrap.appendChild(label);
      list.appendChild(wrap);
      inputs.push(input);
    });
    container.appendChild(list);

    // For a multi-select with a "Not listed" (or similarly exclusive) option:
    // picking it clears and disables every other option, and picking any
    // other option clears and disables it — the two are mutually exclusive.
    if (multi) {
      var exclusive = inputs.filter(function (inp) { return EXCLUSIVE_OPTION_RE.test(inp.value); });
      if (exclusive.length) {
        var syncExclusivity = function () {
          var exclusiveChecked = exclusive.some(function (inp) { return inp.checked; });
          var othersChecked = inputs.some(function (inp) { return exclusive.indexOf(inp) === -1 && inp.checked; });
          inputs.forEach(function (inp) {
            var isExclusive = exclusive.indexOf(inp) > -1;
            inp.disabled = isExclusive ? othersChecked : exclusiveChecked;
          });
        };
        inputs.forEach(function (inp) { inp.addEventListener("change", syncExclusivity); });
        syncExclusivity();
      }
    }
  }

  function renderQuestionNode(letter) {
    var q = questionData(letter);
    var type = QTYPE[letter];
    if (qBadgeEl) qBadgeEl.textContent = letter;
    if (qTitleEl) qTitleEl.textContent = q.question || ("Question " + letter);
    if (qSubEl) {
      if (q.note) { qSubEl.innerHTML = linkify(q.note); qSubEl.hidden = false; }
      else { qSubEl.innerHTML = ""; qSubEl.hidden = true; }
    }
    setError("err-q", "");
    if (qLinkedinSkip) qLinkedinSkip.hidden = (type !== "linkedin");
    if (qNextBtn) qNextBtn.textContent = (letter === "Q") ? "Submit" : "OK";

    var prevAnswer = state.answers[letter];

    if (type === "single" || type === "multi") {
      var opts = (q.options && q.options.length) ? q.options : (DEFAULT_QUESTIONS[letter] ? DEFAULT_QUESTIONS[letter].options : []);
      renderChoiceList(qBodyEl, "qchoice", opts, prevAnswer, type === "multi");
      return;
    }

    if (type === "dropdown") {
      var dropdownOpts = (q.options && q.options.length) ? q.options : (DEFAULT_QUESTIONS[letter] ? DEFAULT_QUESTIONS[letter].options : []);
      qBodyEl.innerHTML = "";
      var dField = document.createElement("div");
      dField.className = "field";
      var select = document.createElement("select");
      select.id = "q-input";
      select.className = "select-input";
      var placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Select one…";
      placeholder.disabled = true;
      if (!prevAnswer) placeholder.selected = true;
      select.appendChild(placeholder);
      dropdownOpts.forEach(function (opt) {
        var optionEl = document.createElement("option");
        optionEl.value = opt;
        optionEl.textContent = opt;
        if (prevAnswer === opt) optionEl.selected = true;
        select.appendChild(optionEl);
      });
      dField.appendChild(select);
      qBodyEl.appendChild(dField);
      return;
    }

    qBodyEl.innerHTML = "";
    var field = document.createElement("div");
    field.className = "field";
    var input = document.createElement("input");
    input.id = "q-input";
    input.type = (type === "email") ? "email" : "text";
    input.autocomplete = (type === "email") ? "email" : "off";
    input.placeholder = (type === "linkedin") ? "https://www.linkedin.com/in/your-name" : "Type your answer here…";
    if (prevAnswer) input.value = prevAnswer;
    field.appendChild(input);
    qBodyEl.appendChild(field);
  }

  function validateQuestionNode(letter) {
    var type = QTYPE[letter];
    var value;

    if (type === "single") {
      var chosen = document.querySelector("input[name='qchoice']:checked");
      if (!chosen) { setError("err-q", "Please choose an option to continue."); return; }
      value = chosen.value;
    } else if (type === "multi") {
      var boxes = document.querySelectorAll("input[name='qchoice']:checked");
      if (boxes.length === 0) { setError("err-q", "Please choose at least one option."); return; }
      value = Array.prototype.slice.call(boxes).map(function (b) { return b.value; });
    } else if (type === "dropdown") {
      var vd = document.getElementById("q-input").value;
      if (!vd) { setError("err-q", "Please choose an option to continue."); return; }
      value = vd;
    } else if (type === "email") {
      var v1 = document.getElementById("q-input").value.trim();
      if (!EMAIL_RE.test(v1)) { setError("err-q", "Please enter a valid email address."); return; }
      value = v1;
    } else if (type === "linkedin") {
      var v2 = document.getElementById("q-input").value.trim();
      if (!v2) { setError("err-q", 'Please enter your LinkedIn profile, or use "I don\'t have a LinkedIn profile" below.'); return; }
      value = v2;
    } else {
      var v3 = document.getElementById("q-input").value.trim();
      if (!v3) { setError("err-q", "Please answer to continue."); return; }
      value = v3;
    }

    setError("err-q", "");
    state.answers[letter] = value;
    advanceAfter(letter, value);
  }

  function afterCompanyKnown() {
    if (String(state.companyFinal || "").trim().toLowerCase() === "capital one") {
      goToNode("qH");
    } else {
      goToNode("qI");
    }
  }

  function advanceAfter(letter, value) {
    if (letter === "A") {
      state.isFirstTime = isFirstTimeAnswer(value);
      goToNode(state.isFirstTime ? "qB" : "qC");
      return;
    }
    if (letter === "B") {
      if (!isYesAnswer(value)) { goToNode("ending2"); return; }
      // A matched returning volunteer already gave us D through T's worth of
      // identity/profile info in the welcome-back pop-up (and could edit it
      // there) — skip straight to picking time slots instead of asking all
      // of that again. An unmatched returning volunteer has no such profile
      // to draw from, so they still go through D onward like a first-timer,
      // just without the email-collection step first-timers get at qC
      // (returning volunteers already gave theirs, to look themselves up).
      if (state.matchedProfile) {
        slotProgramIndex = 0;
        goToNode("slots");
        return;
      }
      goToNode(state.isFirstTime ? "qC" : "qD");
      return;
    }
    if (letter === "C") {
      if (state.isFirstTime) { goToNode("qD"); return; } // just collected for the record — no Volunteer Data lookup for a first-timer
      doVolunteerLookup(value);
      return;
    }
    if (letter === "D") { goToNode("qE"); return; }
    if (letter === "E") { goToNode("qF"); return; }
    if (letter === "F") {
      if (String(value).trim().toLowerCase() === "other") {
        goToNode("qG");
      } else {
        state.companyFinal = value;
        afterCompanyKnown();
      }
      return;
    }
    if (letter === "G") {
      state.companyFinal = value;
      state.answers.F = value; // the real company name, replacing the literal "Other" in the record
      afterCompanyKnown();
      return;
    }
    if (letter === "H") { goToNode("qI"); return; }
    if (letter === "I") { goToNode("qJ"); return; }
    if (letter === "J") { goToNode("qK"); return; }
    if (letter === "K") { goToNode("qL"); return; }
    if (letter === "L") { goToNode("qM"); return; }
    if (letter === "M") { goToNode("qR"); return; }
    if (letter === "R") { slotProgramIndex = 0; goToNode("slots"); return; }
    if (letter === "N") {
      if (isYesAnswer(value)) goToNode("qP"); else goToNode("qO");
      return;
    }
    if (letter === "O") { goToNode("qP"); return; }
    if (letter === "P") { goToNode("qQ"); return; }
    if (letter === "Q") { submitRegistration(); return; }
  }

  /* ------------------------------------------------------------------ */
  /* Volunteer Data lookup + welcome-back / unmatched pop-ups             */
  /* ------------------------------------------------------------------ */

  var matchedModal = document.getElementById("matched-modal");
  var matchedFieldsEl = document.getElementById("matched-profile-fields");
  var matchedEditBtn = document.getElementById("matched-edit-btn");
  var matchedProceedBtn = document.getElementById("matched-proceed-btn");
  var matchedWorking = { profile: {}, eventsHeader: null, events: [], editing: false };

  var unmatchedModal = document.getElementById("unmatched-modal");
  var unmatchedRetryEmail = document.getElementById("unmatched-retry-email");
  var unmatchedRetryBtn = document.getElementById("unmatched-retry-btn");
  var unmatchedContinueBtn = document.getElementById("unmatched-continue-btn");

  function doVolunteerLookup(email) {
    if (!SHEET_WEB_APP_URL) { openUnmatchedModal(); return; } // demo mode — nothing to check against
    if (qNextBtn) { qNextBtn.disabled = true; qNextBtn.textContent = "Checking…"; }
    fetch(SHEET_WEB_APP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "lookup", email: email })
    })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (json && json.ok && json.matched) {
          openMatchedModal(json.profile || {}, json.eventsHeader || null, json.events || []);
        } else {
          openUnmatchedModal();
        }
      })
      .catch(function () { openUnmatchedModal(); }) // couldn't check — don't block registration
      .finally(function () {
        if (qNextBtn) { qNextBtn.disabled = false; qNextBtn.textContent = "OK"; }
      });
  }

  // Headers whose options come from the "Questions" sheet tab's own option
  // lists (row 3 downward of that lettered column) rather than being typed
  // freely — reusing whatever the live sheet already has for that question,
  // so editing these two fields always offers a dropdown of the same
  // choices a registrant picks from elsewhere in the flow.
  var PROFILE_DROPDOWN_FIELDS = [
    { test: /codepath alum/i, letter: "K" },
    { test: /ethnicity/i, letter: "M" }
  ];
  // Headers never shown in the welcome-back pop-up (still kept in the
  // working profile data, just not rendered as a field to edit).
  var PROFILE_HIDDEN_FIELDS = [/participation count/i];

  function findProfileHeader(profile, re) {
    var keys = Object.keys(profile);
    for (var i = 0; i < keys.length; i++) {
      if (re.test(keys[i])) return keys[i];
    }
    return null;
  }

  function renderMatchedFields() {
    matchedFieldsEl.innerHTML = "";
    Object.keys(matchedWorking.profile).forEach(function (header) {
      if (PROFILE_HIDDEN_FIELDS.some(function (re) { return re.test(header); })) return;

      var row = document.createElement("div");
      row.className = "profile-field-row";
      var label = document.createElement("label");
      label.textContent = header;
      var fieldId = "profile-" + slugId(header);
      label.setAttribute("for", fieldId);

      var dropdownField = matchedWorking.editing &&
        PROFILE_DROPDOWN_FIELDS.filter(function (f) { return f.test.test(header); })[0];

      var control;
      if (dropdownField) {
        var opts = questionData(dropdownField.letter).options || [];
        var current = matchedWorking.profile[header] || "";
        control = document.createElement("select");
        control.className = "select-input";
        control.id = fieldId;
        var placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Select one…";
        placeholder.disabled = true;
        control.appendChild(placeholder);
        var matched = false;
        opts.forEach(function (opt) {
          var o = document.createElement("option");
          o.value = opt;
          o.textContent = opt;
          if (opt.trim().toLowerCase() === current.trim().toLowerCase()) { o.selected = true; matched = true; }
          control.appendChild(o);
        });
        if (current && !matched) {
          var custom = document.createElement("option");
          custom.value = current;
          custom.textContent = current;
          custom.selected = true;
          control.appendChild(custom);
        }
        placeholder.selected = !current;
        control.addEventListener("change", function () { matchedWorking.profile[header] = control.value; });
      } else {
        control = document.createElement("input");
        control.type = "text";
        control.id = fieldId;
        control.value = matchedWorking.profile[header] || "";
        control.disabled = !matchedWorking.editing;
        control.addEventListener("input", function () { matchedWorking.profile[header] = control.value; });
      }

      row.appendChild(label);
      row.appendChild(control);
      matchedFieldsEl.appendChild(row);
    });
    if (matchedWorking.eventsHeader) {
      var hr = document.createElement("hr");
      hr.className = "profile-events-divider";
      matchedFieldsEl.appendChild(hr);

      var row2 = document.createElement("div");
      row2.className = "profile-field-row profile-field-row--events";
      var label2 = document.createElement("label");
      label2.textContent = matchedWorking.eventsHeader + ":";
      row2.appendChild(label2);
      var ul = document.createElement("ul");
      ul.className = "profile-events-list";
      (matchedWorking.events || []).forEach(function (ev) {
        var li = document.createElement("li");
        li.textContent = ev;
        ul.appendChild(li);
      });
      row2.appendChild(ul);
      matchedFieldsEl.appendChild(row2);
    }
  }

  function openMatchedModal(profile, eventsHeader, events) {
    matchedWorking = { profile: Object.assign({}, profile), eventsHeader: eventsHeader, events: events || [], editing: false };
    setError("err-matched", "");
    var titleEl = document.getElementById("matched-modal-title");
    if (titleEl) {
      var firstNameHeader = findProfileHeader(matchedWorking.profile, /first name/i);
      var firstName = firstNameHeader ? String(matchedWorking.profile[firstNameHeader] || "").trim() : "";
      titleEl.textContent = firstName ? "Welcome back, " + firstName + "! 👋" : "Welcome back! 👋";
    }
    renderMatchedFields();
    matchedModal.hidden = false;
  }

  if (matchedEditBtn) {
    matchedEditBtn.addEventListener("click", function () {
      matchedWorking.editing = true;
      setError("err-matched", "");
      renderMatchedFields();
    });
  }
  if (matchedProceedBtn) {
    matchedProceedBtn.addEventListener("click", function () {
      if (matchedWorking.editing) {
        var linkedinHeader = findProfileHeader(matchedWorking.profile, /linkedin/i);
        if (linkedinHeader) {
          var linkedinValue = String(matchedWorking.profile[linkedinHeader] || "").trim();
          if (linkedinValue && !LINKEDIN_RE.test(linkedinValue)) {
            setError("err-matched", "Please enter a valid LinkedIn profile URL (e.g. https://www.linkedin.com/in/your-name).");
            var el = document.getElementById("profile-" + slugId(linkedinHeader));
            if (el) el.focus();
            return;
          }
        }
      }
      setError("err-matched", "");
      state.matchedProfile = Object.assign({}, matchedWorking.profile);
      matchedModal.hidden = true;
      goToNode("qB");
    });
  }

  function openUnmatchedModal() {
    if (unmatchedRetryEmail) unmatchedRetryEmail.value = "";
    unmatchedModal.hidden = false;
  }

  if (unmatchedRetryBtn) {
    unmatchedRetryBtn.addEventListener("click", function () {
      var v = unmatchedRetryEmail.value.trim();
      if (!v || !EMAIL_RE.test(v)) { unmatchedRetryEmail.focus(); return; }
      unmatchedModal.hidden = true;
      state.answers.C = v;
      doVolunteerLookup(v);
    });
  }
  if (unmatchedContinueBtn) {
    unmatchedContinueBtn.addEventListener("click", function () {
      unmatchedModal.hidden = true;
      state.matchedProfile = null;
      goToNode("qB");
    });
  }

  /* ------------------------------------------------------------------ */
  /* Time slots — one program's screen at a time, options from Page 1    */
  /* row 10 downward for that program's column.                          */
  /* ------------------------------------------------------------------ */

  function renderSlotsNode() {
    var key = state.programs[slotProgramIndex];
    var program = PROGRAMS[key];
    var badge = document.getElementById("slots-badge");
    if (badge) badge.textContent = String(slotProgramIndex + 1);

    var label = program ? program.label : key;
    document.getElementById("q-slots-title").textContent = "Choose your times for " + label;

    var rangeEl = document.getElementById("q-slots-range");
    if (rangeEl) {
      if (program && program.range) {
        rangeEl.textContent = "(" + program.range + ")";
        rangeEl.hidden = false;
      } else {
        rangeEl.textContent = "";
        rangeEl.hidden = true;
      }
    }

    // The screen's whole body copy — including any "What happens next?"
    // section — is whatever's written in Page 1 row 8 for this program's
    // column (see gas/Code.gs), run through the same paragraph/bold
    // formatter the ending screens use, rather than any fixed wording here.
    var subEl = document.getElementById("q-slots-sub");
    if (subEl) {
      var noteText = (program && program.slotNote) || DEFAULT_SLOT_NOTE;
      subEl.innerHTML = formatEndingMessageHtml(noteText);
    }
    setError("err-slots", "");

    var wrap = document.getElementById("slot-options");
    wrap.innerHTML = "";
    var options = (program && program.slotOptions) || [];
    var prevChecked = state.slots[key] || [];

    options.forEach(function (text, i) {
      var choiceWrap = document.createElement("div");
      choiceWrap.className = "choice slot-choice";
      var input = document.createElement("input");
      input.type = "checkbox";
      input.name = "slotchoice";
      input.value = text;
      input.id = "slot-" + i;
      if (prevChecked.indexOf(text) > -1) input.checked = true;
      input.addEventListener("change", function () {
        var checked = document.querySelectorAll("input[name='slotchoice']:checked");
        if (checked.length > SLOT_MAX) {
          input.checked = false;
          setError("err-slots", "You can choose up to " + SLOT_MAX + " times.");
        } else {
          setError("err-slots", "");
        }
      });
      var label = document.createElement("label");
      label.setAttribute("for", input.id);
      label.innerHTML = '<span class="choice-mark">' + String.fromCharCode(65 + (i % 26)) + '</span>' +
        '<span class="choice-body"><span class="choice-title">' + escapeHtml(text) + '</span></span>';
      choiceWrap.appendChild(input);
      choiceWrap.appendChild(label);
      wrap.appendChild(choiceWrap);
    });

    if (options.length === 0) {
      var note = document.createElement("p");
      note.className = "q-sub";
      note.textContent = "No time slots are listed yet for this program — add them to Page 1, row 10 downward, in its column.";
      wrap.appendChild(note);
    }
  }

  function advanceSlots() {
    var key = state.programs[slotProgramIndex];
    var program = PROGRAMS[key];
    var checked = document.querySelectorAll("input[name='slotchoice']:checked");
    var ids = Array.prototype.slice.call(checked).map(function (i) { return i.value; });
    if ((program && program.slotOptions && program.slotOptions.length > 0) && ids.length < 1) {
      setError("err-slots", "Please choose at least one time slot.");
      return;
    }
    setError("err-slots", "");
    state.slots[key] = ids;

    // Came here by clicking "Edit" on one program's row in slotreview —
    // once that one program is confirmed, go straight back to the review
    // screen rather than walking through the remaining programs again.
    if (editingSlotFromReview) {
      editingSlotFromReview = false;
      navHistory.push({ node: "slots", slotProgramIndex: slotProgramIndex });
      goToNode("slotreview", true);
      return;
    }

    // Record the history entry ourselves, with the program index BEFORE
    // incrementing it, so "back" from the next program's screen (or from
    // slotreview, after the last program) returns to THIS program's screen
    // with the right index — then skip goToNode's own automatic push.
    navHistory.push({ node: "slots", slotProgramIndex: slotProgramIndex });
    slotProgramIndex++;
    if (slotProgramIndex < state.programs.length) {
      goToNode("slots", true);
    } else {
      goToNode("slotreview", true);
    }
  }

  function renderSlotReview() {
    var listEl = document.getElementById("slotreview-list");
    listEl.innerHTML = "";
    state.programs.forEach(function (key, idx) {
      var program = PROGRAMS[key];
      var ids = state.slots[key] || [];
      var dt = document.createElement("dt");
      dt.textContent = program ? program.label : key;
      var dd = document.createElement("dd");
      dd.textContent = ids.join("; ") || "—";
      var edit = document.createElement("span");
      edit.className = "edit-link";
      edit.textContent = "Edit";
      edit.addEventListener("click", function () { editingSlotFromReview = true; slotProgramIndex = idx; goToNode("slots"); });
      dd.appendChild(edit);
      var row = document.createElement("div");
      row.className = "review-row";
      row.appendChild(dt);
      row.appendChild(dd);
      listEl.appendChild(row);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Ending screens 1/2/3 (sheet-driven) + International Interest         */
  /* ------------------------------------------------------------------ */

  var endingEls = {
    ending1: { title: document.getElementById("ending1-title"), message: document.getElementById("ending1-message") },
    ending2: { title: document.getElementById("ending2-title"), message: document.getElementById("ending2-message") },
    ending3: { title: document.getElementById("ending3-title"), message: document.getElementById("ending3-message") }
  };
  var ENDING_DATA = {
    ending1: { title: "You're all set!", message: "Thanks for registering to volunteer with CodePath." },
    ending2: { title: "Thanks for your interest!", message: "Our programs currently require volunteers to be based in the United States. Leave an email below if you'd like us to keep you posted." },
    ending3: { title: "Thanks again!", message: "We'll be in touch with more ways to get involved." }
  };

  // A sheet-editor can write the ending message with a bracketed token like
  // "[First Name of the Volunteer]" (any wording with "first name" inside
  // brackets) to have it replaced with the actual registrant's first name.
  var FIRST_NAME_TOKEN_RE = /\[\s*first\s*name[^\]]*\]/gi;

  // Phrases that are always bolded in the ending message, regardless of
  // whether the sheet editor wrapped them in **double asterisks** — case-
  // insensitive, matched as whole words/punctuation so a near-identical
  // sentence elsewhere isn't affected. Each entry's `re` is matched against
  // the paragraph's HTML *after* linkify (so a matched sentence that
  // contains an email address, like the "keep an eye out" one below, has to
  // span the <a href="mailto:...">...</a> markup rather than the plain
  // address — [\s\S]*? bridges that gap). `className`, when set, is added
  // to that phrase's <strong> tag so it can be styled differently in CSS
  // (see "ending-heading" in styles.css) from an ordinary bolded sentence.
  var ALWAYS_BOLD_PHRASES = [
    { re: /what happens next\?/gi, className: "ending-heading" },
    { re: /we['’]ll send calendar holds for your selected time\(s\) within three business days\.?/gi, className: null },
    { re: /please keep an eye out for emails from[\s\S]*?add us to your contacts so important session information doesn['’]t end up in spam\.?/gi, className: null }
  ];

  // Once a registration goes through, finishRegistration() records the name
  // here so that a later sheet-content poll (every 30s, see pollSheetContent)
  // re-rendering Ending Screen 1 with fresh sheet text doesn't blank the
  // name back out to the raw "[First Name ...]" token — applyEndingScreen
  // always re-applies this if it's set, not just right after submitting.
  var lastKnownFirstName = null;

  // Prefer a matched returning volunteer's saved first name; otherwise use
  // whatever was typed at question D (first-timers, and unmatched returning
  // volunteers who went through D themselves).
  function volunteerFirstName() {
    var profile = state.matchedProfile;
    if (profile) {
      var header = findProfileHeader(profile, /first name/i);
      var fromProfile = header ? String(profile[header] || "").trim() : "";
      if (fromProfile) return fromProfile;
    }
    return String(state.answers.D || "").trim();
  }

  // Formats a sheet-driven ending message: blank-line-separated paragraphs
  // become separate <p> tags, **double asterisks** become bold, and any
  // link/email is still made clickable (via linkify) — letting a sheet
  // editor write a message with the same paragraph/bold structure as a
  // normal doc, no HTML required. If firstName is given, the bracketed
  // "[First Name ...]" token is swapped for it (and bolded) first; blank
  // firstName just removes the token (also tidying a leftover ", ." left
  // behind). ALWAYS_BOLD_PHRASES are bolded on top of any ** markup.
  function formatEndingMessageHtml(text, firstName) {
    var str = String(text || "");
    if (firstName !== undefined) {
      str = str.replace(FIRST_NAME_TOKEN_RE, firstName ? "**" + firstName + "**" : "");
      str = str.replace(/,\s*\./g, ".").replace(/[ \t]+([.,])/g, "$1");
    }
    var paragraphs = str.split(/\n\s*\n+/).map(function (p) { return p.trim(); }).filter(Boolean);
    return paragraphs.map(function (para) {
      var html = linkify(para).replace(/\n/g, "<br>");
      html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
      ALWAYS_BOLD_PHRASES.forEach(function (item) {
        html = html.replace(item.re, function (match) {
          return item.className ? '<strong class="' + item.className + '">' + match + "</strong>" : "<strong>" + match + "</strong>";
        });
      });
      return "<p>" + html + "</p>";
    }).join("");
  }

  function applyEndingScreen(key, data, vars) {
    if (data) ENDING_DATA[key] = data;
    var els = endingEls[key];
    var d = ENDING_DATA[key];
    if (!els || !d) return;
    if (els.title) els.title.textContent = d.title || "";
    // Ending Screen 1 keeps showing the real name on every re-render (e.g.
    // a periodic sheet-content refresh) once a registration has gone
    // through, even if this particular call wasn't passed vars itself.
    var firstName = (vars && vars.firstName !== undefined) ? vars.firstName
      : (key === "ending1" ? lastKnownFirstName : undefined);
    if (els.message) els.message.innerHTML = formatEndingMessageHtml(d.message || "", firstName === null ? undefined : firstName);
  }

  var ending2EmailInput = document.getElementById("ending2-email");
  var ending2NextBtn = document.getElementById("ending2-next-btn");
  if (ending2EmailInput && ending2NextBtn) {
    ending2EmailInput.addEventListener("input", function () {
      var v = ending2EmailInput.value.trim();
      if (!v) { ending2NextBtn.textContent = "Next"; ending2NextBtn.disabled = false; }
      else if (EMAIL_RE.test(v)) { ending2NextBtn.textContent = "Submit"; ending2NextBtn.disabled = false; }
      else { ending2NextBtn.textContent = "Submit"; ending2NextBtn.disabled = true; }
    });
  }

  function postAction(action, payload) {
    if (!SHEET_WEB_APP_URL) return;
    var body = Object.assign({ action: action }, payload);
    fetch(SHEET_WEB_APP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    }).catch(function () { /* best-effort — the registrant already saw their confirmation */ });
  }

  /* ------------------------------------------------------------------ */
  /* Final submission (column Q's button)                                */
  /* ------------------------------------------------------------------ */

  // Re-renders Ending Screen 1 with the registrant's real first name swapped
  // into its "[First Name ...]" token, then wipes the back-navigation
  // history before showing it — once a registration is submitted, the
  // floating ↑ (back) rail is hidden on this screen (see goToNode) AND the
  // history itself is cleared, so there is no path back into the form to
  // submit it a second time.
  function finishRegistration() {
    lastKnownFirstName = volunteerFirstName();
    applyEndingScreen("ending1", null, { firstName: lastKnownFirstName });
    navHistory = [];
    goToNode("ending1");
  }

  function submitRegistration() {
    var payload = {
      action: "register",
      submittedAt: new Date().toISOString(),
      isFirstTime: !!state.isFirstTime,
      programs: state.programs,
      slots: state.slots,
      answers: state.answers,
      companyFinal: state.companyFinal || "",
      matchedProfile: state.matchedProfile || null
    };

    try { console.log("[CodePath volunteer registration]", payload); } catch (e) { /* no console */ }

    if (!SHEET_WEB_APP_URL) {
      clearDraft();
      finishRegistration();
      return;
    }

    setError("err-q", "");
    if (qNextBtn) { qNextBtn.disabled = true; qNextBtn.textContent = "Submitting…"; }

    fetch(SHEET_WEB_APP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (json && json.ok === false) throw new Error(json.error || "Unknown error");
        clearDraft();
        finishRegistration();
      })
      .catch(function (err) {
        setError("err-q", "We couldn't save your registration (" + err.message + "). Please try again.");
      })
      .finally(function () {
        if (qNextBtn) { qNextBtn.disabled = false; qNextBtn.textContent = "Submit"; }
      });
  }

  /* ------------------------------------------------------------------ */
  /* Non-question steps dispatcher (slotreview confirm, ending2 next)    */
  /* ------------------------------------------------------------------ */

  function validateAndAdvance(step) {
    if (step === "slotreview") { goToNode("qN"); return; }
    if (step === "ending2") {
      var v = (ending2EmailInput ? ending2EmailInput.value : "").trim();
      if (v && !EMAIL_RE.test(v)) return; // the Submit button is disabled in this case already
      if (v) postAction("international", { email: v, submittedAt: new Date().toISOString() });
      goToNode("ending3");
      return;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Welcome-screen program cards (unchanged mechanic)                   */
  /* ------------------------------------------------------------------ */

  var programListEl = document.getElementById("program-list");
  var programChoiceListEl = document.getElementById("program-choice-list");
  var welcomeCta = document.getElementById("welcome-cta");
  var welcomeCtaHint = document.getElementById("welcome-cta-hint");
  var welcomeTitleEl = document.getElementById("welcome-title");
  var welcomeLedeEl = document.getElementById("welcome-lede");

  var PROGRAM_ICONS = ["📄", "🤝", "🎓", "💻", "📚", "✏️", "🎯"];

  function checkboxFor(card) {
    return document.getElementById("program-" + card.getAttribute("data-program"));
  }

  function syncProgramCards() {
    var cards = document.querySelectorAll(".program-card[data-program]");
    var anyChecked = false;
    cards.forEach(function (card) {
      var box = checkboxFor(card);
      var checked = !!(box && box.checked);
      if (checked) anyChecked = true;
      card.classList.toggle("is-selected", checked);
      card.setAttribute("aria-checked", String(checked));
    });
    if (welcomeCta) welcomeCta.disabled = !anyChecked;
    if (welcomeCtaHint) {
      welcomeCtaHint.textContent = anyChecked ? "Takes about 4 minutes" : "Select at least one week to continue";
    }
  }

  function toggleProgramCard(card) {
    if (card.classList.contains("is-closed")) return;
    var box = checkboxFor(card);
    if (!box) return;
    box.checked = !box.checked;
    syncProgramCards();
  }

  document.addEventListener("click", function (e) {
    var card = e.target.closest(".program-card[data-program]");
    if (card) toggleProgramCard(card);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== " " && e.key !== "Enter") return;
    var card = e.target.closest(".program-card[data-program]");
    if (!card) return;
    e.preventDefault();
    toggleProgramCard(card);
  });

  function renderProgramCards(list) {
    if (!programListEl) return;
    programListEl.innerHTML = "";
    list.forEach(function (p, i) {
      var status = String(p.status || "Open").trim();
      var lower = status.toLowerCase();
      var closed = lower === "closed";
      var waitlist = lower === "waitlist";

      var card = document.createElement("div");
      card.className = "program-card" + (closed ? " is-closed" : "");
      card.setAttribute("data-program", p.key);
      card.setAttribute("role", "checkbox");
      card.setAttribute("aria-checked", "false");
      if (closed) card.setAttribute("aria-disabled", "true");
      else card.setAttribute("tabindex", "0");

      var check = document.createElement("div");
      check.className = "program-card__check";
      check.setAttribute("aria-hidden", "true");
      card.appendChild(check);

      var icon = document.createElement("div");
      icon.className = "program-card__icon";
      icon.setAttribute("aria-hidden", "true");
      var customIcon = (p.icon || "").trim();
      if (/^https?:\/\//i.test(customIcon)) {
        var img = document.createElement("img");
        img.src = customIcon;
        img.alt = "";
        icon.appendChild(img);
      } else if (customIcon) {
        icon.textContent = customIcon;
      } else {
        icon.textContent = PROGRAM_ICONS[i % PROGRAM_ICONS.length];
      }
      card.appendChild(icon);

      var h3 = document.createElement("h3");
      h3.textContent = p.title;
      if (waitlist || closed) {
        var badge = document.createElement("span");
        badge.className = "status-badge " + (waitlist ? "status-badge--waitlist" : "status-badge--closed");
        badge.textContent = waitlist ? "Waitlist" : "Closed";
        h3.appendChild(badge);
      }
      card.appendChild(h3);

      if (p.date) {
        var when = document.createElement("p");
        when.className = "when";
        when.textContent = p.date;
        card.appendChild(when);
      }
      if (p.description) {
        var desc = document.createElement("p");
        desc.textContent = p.description;
        card.appendChild(desc);
      }
      programListEl.appendChild(card);
    });
  }

  function renderProgramChoices(list) {
    if (!programChoiceListEl) return;
    var prevChecked = {};
    document.querySelectorAll("input[name='program']").forEach(function (box) {
      prevChecked[box.value] = box.checked;
    });

    programChoiceListEl.innerHTML = "";
    list.forEach(function (p) {
      var closed = String(p.status || "Open").trim().toLowerCase() === "closed";
      var input = document.createElement("input");
      input.type = "checkbox";
      input.id = "program-" + p.key;
      input.name = "program";
      input.value = p.key;
      if (closed) input.disabled = true;
      else if (prevChecked[p.key]) input.checked = true;
      programChoiceListEl.appendChild(input);
    });
  }

  function applyProgramList(list) {
    var next = {};
    list.forEach(function (p) {
      if (String(p.status || "Open").trim().toLowerCase() === "closed") return;
      next[p.key] = {
        key: p.key,
        label: p.title,
        range: p.date || "",
        slotNote: p.slotNote || "",
        slotOptions: p.slotOptions || []
      };
    });
    PROGRAMS = next;
    renderProgramChoices(list);
    renderProgramCards(list);
    syncProgramCards();
  }

  /* ------------------------------------------------------------------ */
  /* Live content sync (Page 1 + Questions + Ending screens)              */
  /* ------------------------------------------------------------------ */

  var SHEET_CONTENT_POLL_MS = 30000;
  var SHEET_CACHE_KEY = "cp-volunteer-sheet-cache-v2";

  function saveSheetCache(data) {
    try { localStorage.setItem(SHEET_CACHE_KEY, JSON.stringify(data)); } catch (e) { /* skip */ }
  }
  function loadSheetCache() {
    try {
      var raw = localStorage.getItem(SHEET_CACHE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      return (data && Array.isArray(data.programs)) ? data : null;
    } catch (e) { return null; }
  }

  function applySheetData(data) {
    if (!data || data.ok === false || !Array.isArray(data.programs)) return;
    if (data.headline && welcomeTitleEl) welcomeTitleEl.textContent = data.headline;
    if (data.lede && welcomeLedeEl) welcomeLedeEl.textContent = data.lede;
    applyProgramList(data.programs);
    if (data.questions) {
      Object.keys(data.questions).forEach(function (letter) {
        if (data.questions[letter]) QUESTIONS[letter] = data.questions[letter];
      });
      // Re-render the question currently on screen, if any, with fresh text.
      if (/^q[A-R]$/.test(currentNode)) renderQuestionNode(currentNode.slice(1));
    }
    if (data.ending1) applyEndingScreen("ending1", data.ending1);
    if (data.ending2) applyEndingScreen("ending2", data.ending2);
    if (data.ending3) applyEndingScreen("ending3", data.ending3);
  }

  function pollSheetContent() {
    if (!SHEET_WEB_APP_URL) return;
    var sep = SHEET_WEB_APP_URL.indexOf("?") > -1 ? "&" : "?";
    fetch(SHEET_WEB_APP_URL + sep + "action=content&t=" + Date.now())
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data || data.ok === false || !Array.isArray(data.programs)) return;
        applySheetData(data);
        saveSheetCache(data);
      })
      .catch(function () { /* offline, blocked, or not deployed yet — keep showing the last known content */ });
  }

  /* ------------------------------------------------------------------ */
  /* "Email support" pill                                                 */
  /* ------------------------------------------------------------------ */

  var emailPill = document.getElementById("email-support-pill");
  var emailLabel = document.getElementById("email-support-label");
  if (emailPill && emailLabel) {
    emailPill.addEventListener("click", function () {
      var email = emailPill.getAttribute("data-email");
      try {
        navigator.clipboard.writeText(email).then(function () {
          emailLabel.textContent = "Copied: " + email;
        }, function () { emailLabel.textContent = email; });
      } catch (e) { emailLabel.textContent = email; }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Selection review pop-up — welcome screen's program-week confirm      */
  /* ------------------------------------------------------------------ */

  var reviewModal = document.getElementById("review-modal");
  var reviewModalList = document.getElementById("review-modal-list");
  var reviewModalClose = document.getElementById("review-modal-close");
  var reviewModalEdit = document.getElementById("review-modal-edit");
  var reviewModalProceed = document.getElementById("review-modal-proceed");
  var reviewModalLastFocus = null;

  function openReviewModal() {
    if (!reviewModal) { state.programs = Array.prototype.slice.call(document.querySelectorAll("input[name='program']:checked")).map(function (i) { return i.value; }); goToNode("qA"); return; }
    var checked = Array.prototype.slice.call(document.querySelectorAll("input[name='program']:checked"));
    if (checked.length === 0) { syncProgramCards(); return; }

    if (reviewModalList) {
      reviewModalList.innerHTML = "";
      checked.forEach(function (box) {
        var program = PROGRAMS[box.value];
        var li = document.createElement("li");
        var title = document.createElement("span");
        title.className = "modal-review-title";
        title.textContent = program ? program.label : box.value;
        li.appendChild(title);
        if (program && program.range) {
          var date = document.createElement("span");
          date.className = "modal-review-date";
          date.textContent = program.range;
          li.appendChild(date);
        }
        reviewModalList.appendChild(li);
      });
    }
    reviewModalLastFocus = document.activeElement;
    reviewModal.hidden = false;
    if (reviewModalClose) reviewModalClose.focus();
  }

  function closeReviewModal() {
    if (!reviewModal) return;
    reviewModal.hidden = true;
    if (reviewModalLastFocus && typeof reviewModalLastFocus.focus === "function") reviewModalLastFocus.focus();
  }

  if (reviewModalClose) reviewModalClose.addEventListener("click", closeReviewModal);
  if (reviewModalEdit) reviewModalEdit.addEventListener("click", closeReviewModal);
  if (reviewModalProceed) {
    reviewModalProceed.addEventListener("click", function () {
      state.programs = Array.prototype.slice.call(document.querySelectorAll("input[name='program']:checked")).map(function (i) { return i.value; });
      closeReviewModal();
      goToNode("qA");
    });
  }
  if (reviewModal) {
    reviewModal.addEventListener("click", function (e) { if (e.target === reviewModal) closeReviewModal(); });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && reviewModal && !reviewModal.hidden) closeReviewModal();
  });

  /* ------------------------------------------------------------------ */
  /* Event wiring                                                        */
  /* ------------------------------------------------------------------ */

  document.addEventListener("click", function (e) {
    var actionEl = e.target.closest("[data-action]");
    if (!actionEl) return;
    var action = actionEl.getAttribute("data-action");

    if (action === "start") { openReviewModal(); return; }
    if (action === "q-next") { validateQuestionNode(currentNode.slice(1)); return; }
    if (action === "slots-next") { advanceSlots(); return; }
    if (action === "skip-linkedin") { state.answers.J = ""; advanceAfter("J", ""); return; }
    if (action === "next") { validateAndAdvance(actionEl.getAttribute("data-step")); return; }

    // The floating back/forward rail (bottom-right ↑/↓ buttons): ↑ steps
    // back through navHistory (this is also how the slot-review screen's
    // per-row "Edit" link gets back to review once a program's edit is
    // confirmed); ↓ triggers whatever the current screen's own primary
    // continue button does.
    if (action === "prev") { goBack(); return; }
    if (action === "next-nav") {
      if (currentNode === "welcome") { openReviewModal(); return; }
      var activeScreen = screens[physicalFor(currentNode)];
      var advanceBtn = activeScreen && activeScreen.querySelector(".btn-advance");
      if (advanceBtn && !advanceBtn.disabled) advanceBtn.click();
      return;
    }

    if (action === "restart") {
      e.preventDefault();
      state = freshState();
      slotProgramIndex = 0;
      editingSlotFromReview = false;
      navHistory = [];
      document.querySelectorAll("input[type='checkbox'], input[type='radio']").forEach(function (i) { i.checked = false; });
      document.querySelectorAll("input[type='text'], input[type='email'], textarea").forEach(function (i) { i.value = ""; });
      if (matchedModal) matchedModal.hidden = true;
      if (unmatchedModal) unmatchedModal.hidden = true;
      if (ending2NextBtn) { ending2NextBtn.textContent = "Next"; ending2NextBtn.disabled = false; }
      clearDraft();
      syncProgramCards();
      goToNode("welcome", true);
      return;
    }
  });

  // Enter-to-advance: find the primary ".btn-advance" button in the active screen.
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    if (e.target.tagName === "TEXTAREA") return;
    var screen = screens[physicalFor(currentNode)];
    if (!screen) return;
    var btn = screen.querySelector(".btn-advance");
    if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
  });

  /* ------------------------------------------------------------------ */
  /* Boot                                                                 */
  /* ------------------------------------------------------------------ */

  var cachedSheetData = SHEET_WEB_APP_URL ? loadSheetCache() : null;
  applyEndingScreen("ending1", null);
  applyEndingScreen("ending2", null);
  applyEndingScreen("ending3", null);
  if (cachedSheetData) {
    applySheetData(cachedSheetData);
  } else {
    applyProgramList(DEFAULT_PROGRAM_LIST);
  }
  updateProgress();

  if (SHEET_WEB_APP_URL) {
    pollSheetContent();
    setInterval(pollSheetContent, SHEET_CONTENT_POLL_MS);
  }
})();
