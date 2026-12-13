/* ==========================================================================
   CodePath Volunteer Registration — stepper logic
   Vanilla JS, no build step, no dependencies. Safe to open as a plain file.
   ========================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Data: programs + time slots                                        */
  /* NOTE: slot times below mirror the structure of the source form      */
  /* (3 slots the first day, 5/day midweek, 3 on the last day). Swap in  */
  /* your real dates/times here — everything downstream reads this.      */
  /* ------------------------------------------------------------------ */

  function buildWeek(dayLabels) {
    // dayLabels: [{date:'Mon, Oct 26'}, ...] length 5, Mon..Fri
    var pattern = [
      ["11am–12pm PT · 2–3pm ET"],
      ["7–8am PT · 10–11am ET", "9–10am PT · 12–1pm ET", "11am–12pm PT · 2–3pm ET", "12–1pm PT · 3–4pm ET", "2–3pm PT · 5–6pm ET"],
      ["7–8am PT · 10–11am ET", "9–10am PT · 12–1pm ET", "11am–12pm PT · 2–3pm ET", "12–1pm PT · 3–4pm ET", "2–3pm PT · 5–6pm ET"],
      ["7–8am PT · 10–11am ET", "9–10am PT · 12–1pm ET", "11am–12pm PT · 2–3pm ET", "12–1pm PT · 3–4pm ET", "2–3pm PT · 5–6pm ET"],
      ["11am–12pm PT · 2–3pm ET", "12–1pm PT · 3–4pm ET", "2–3pm PT · 5–6pm ET"]
    ];
    // Monday gets the reduced 1-slot set to match the captured source; adjust freely.
    pattern[0] = ["11am–12pm PT · 2–3pm ET", "12–1pm PT · 3–4pm ET", "2–3pm PT · 5–6pm ET"];

    var slots = [];
    dayLabels.forEach(function (day, i) {
      pattern[i].forEach(function (time, j) {
        slots.push({ id: day.key + "-" + j, date: day.date, time: time });
      });
    });
    return slots;
  }

  // Populated by applyProgramList() below — from DEFAULT_PROGRAM_LIST at
  // boot, then overwritten whenever a Sheet-content poll succeeds.
  var PROGRAMS = {};

  var SLOT_MAX = 3;

  /* ------------------------------------------------------------------ */
  /* Backend: paste your deployed Google Apps Script web app URL here    */
  /* (see gas/Code.gs for the script + deploy steps). Left empty, the     */
  /* form still works end-to-end but only logs locally — handy for       */
  /* previewing before the Sheet is wired up.                            */
  /* ------------------------------------------------------------------ */
  var SHEET_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbwzkoeZXOeKweg1RazjBV98vYuYXMxnYCfU8qyG3sZMjdlROu4GcbGIS6sMXm9xo-4V/exec";

  /* ------------------------------------------------------------------ */
  /* Step order + state                                                  */
  /* ------------------------------------------------------------------ */

  var STEPS = ["welcome", "programs", "page3email", "first-name", "last-name", "email", "slots", "zoom", "review", "done"];
  // Steps that count toward the visible "Step X of Y" / progress bar.
  var COUNTED = ["programs", "page3email", "first-name", "last-name", "email", "slots", "zoom", "review"];

  var state = {
    programs: [],          // ["resume", "mentorship"]
    page2Answer: "",        // the chosen option from the "Page 2" sheet question
    page3Email: "",         // the email address collected on the "Page 3" sheet question
    questionsAnswer: "",    // the chosen option from the "Questions" sheet question (first-timer branch only)
    firstName: "",
    lastName: "",
    email: "",
    slots: {},              // { resume: ["r-mon-0", ...], mentorship: [...] }
    zoom: "",               // "yes" | "no"
    zoomAlt: ""
  };

  var current = "welcome";
  var DRAFT_KEY = "codepath-volunteer-draft-v1";

  /* ------------------------------------------------------------------ */
  /* DOM refs                                                            */
  /* ------------------------------------------------------------------ */

  var screens = {};
  document.querySelectorAll(".screen").forEach(function (el) {
    screens[el.getAttribute("data-screen")] = el;
  });
  var progressFill = document.getElementById("progress-fill");
  var progressBar = document.getElementById("progressbar");
  var stepCounter = document.getElementById("step-counter");
  var slotGroupsEl = document.getElementById("slot-groups");
  var reviewListEl = document.getElementById("review-list");

  /* ------------------------------------------------------------------ */
  /* Draft persistence (per-viewer convenience only — never required)    */
  /* ------------------------------------------------------------------ */

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ state: state, current: current }));
    } catch (e) { /* storage unavailable — fine, just skip persistence */ }
  }

  function loadDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && parsed.state) {
        state = Object.assign(state, parsed.state);
      }
    } catch (e) { /* ignore corrupt/blocked storage */ }
  }

  function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------------ */
  /* Screen transitions                                                  */
  /* ------------------------------------------------------------------ */

  function goTo(name) {
    if (!screens[name]) return;
    screens[current].classList.remove("is-active");
    screens[name].classList.add("is-active");
    current = name;

    if (name === "slots") renderSlotGroups();
    if (name === "review") renderReview();
    if (name === "done") renderDone();

    updateProgress();
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    focusFirstField(name);
    saveDraft();
  }

  function updateProgress() {
    if (current === "welcome") {
      progressFill.style.width = "0%";
      progressBar.setAttribute("aria-valuenow", "0");
      stepCounter.textContent = "Start";
      return;
    }
    if (current === "done") {
      progressFill.style.width = "100%";
      progressBar.setAttribute("aria-valuenow", "100");
      stepCounter.textContent = "Done";
      return;
    }
    if (current === "questions") {
      progressFill.style.width = "15%";
      progressBar.setAttribute("aria-valuenow", "15");
      stepCounter.textContent = "One more question";
      return;
    }
    if (current === "ending1" || current === "ending2" || current === "ending3") {
      progressFill.style.width = "100%";
      progressBar.setAttribute("aria-valuenow", "100");
      stepCounter.textContent = "All set";
      return;
    }
    var idx = COUNTED.indexOf(current);
    var pct = Math.round(((idx + 1) / COUNTED.length) * 100);
    progressFill.style.width = pct + "%";
    progressBar.setAttribute("aria-valuenow", String(pct));
    stepCounter.textContent = "Step " + (idx + 1) + " of " + COUNTED.length;
  }

  function focusFirstField(name) {
    var screen = screens[name];
    if (!screen) return;
    var field = screen.querySelector("input[type='text'], input[type='email']");
    if (field) { try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); } }
  }

  /* ------------------------------------------------------------------ */
  /* Validation + advance per step                                       */
  /* ------------------------------------------------------------------ */

  function setError(id, msg) {
    var el = document.getElementById(id);
    if (el) el.textContent = msg || "";
  }

  // First-timer branch: true if the Page 2 answer indicates this is the
  // registrant's first time volunteering. Matched loosely (contains "first
  // time", case-insensitive) so small wording edits in the sheet don't
  // silently break the branch — tell me if you want an exact-match instead.
  function isFirstTimeAnswer(value) {
    return String(value || "").trim().toLowerCase().indexOf("first time") > -1;
  }

  function validateAndAdvance(step) {
    if (step === "programs") {
      var chosen = document.querySelector("input[name='page2choice']:checked");
      if (!chosen) {
        setError("err-programs", "Please choose an option to continue.");
        return;
      }
      setError("err-programs", "");
      state.page2Answer = chosen.value;
      if (isFirstTimeAnswer(chosen.value)) {
        goTo("questions");
      } else {
        goTo("page3email");
      }
      return;
    }

    if (step === "questions") {
      var qChosen = document.querySelector("input[name='questionschoice']:checked");
      if (!qChosen) {
        setError("err-questions", "Please choose an option to continue.");
        return;
      }
      setError("err-questions", "");
      state.questionsAnswer = qChosen.value;
      // Assumption: "ending2" is reached only when the chosen option reads
      // exactly "Yes" (case-insensitive) — any other answer goes to
      // "ending1". Tell me if the branching rule should match differently.
      if (String(qChosen.value || "").trim().toLowerCase() === "yes") {
        goTo("ending2");
      } else {
        goTo("ending1");
      }
      return;
    }

    if (step === "ending2") {
      goTo("ending3");
      return;
    }

    if (step === "page3email") {
      var page3Val = document.getElementById("page3-email").value.trim();
      var page3Ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(page3Val);
      if (!page3Ok) { setError("err-page3email", "Please enter a valid email address."); return; }
      setError("err-page3email", "");
      state.page3Email = page3Val;
      goTo("first-name");
      return;
    }

    if (step === "first-name") {
      var v = document.getElementById("first-name").value.trim();
      if (!v) { setError("err-first-name", "Please enter your first name."); return; }
      setError("err-first-name", "");
      state.firstName = v;
      goTo("last-name");
      return;
    }

    if (step === "last-name") {
      var v2 = document.getElementById("last-name").value.trim();
      if (!v2) { setError("err-last-name", "Please enter your last name."); return; }
      setError("err-last-name", "");
      state.lastName = v2;
      goTo("email");
      return;
    }

    if (step === "email") {
      var v3 = document.getElementById("email").value.trim();
      var ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v3);
      if (!ok) { setError("err-email", "Please enter a valid email address."); return; }
      setError("err-email", "");
      state.email = v3;
      goTo("slots");
      return;
    }

    if (step === "slots") {
      var allOk = true;
      var collected = {};
      state.programs.forEach(function (key) {
        var program = PROGRAMS[key];
        if (!program || !program.slots || program.slots.length === 0) {
          collected[key] = []; // nothing to schedule — date didn't parse, or it has no slots
          return;
        }
        var group = document.querySelectorAll("input[name='slots-" + key + "']:checked");
        var ids = Array.prototype.slice.call(group).map(function (i) { return i.value; });
        collected[key] = ids;
        if (ids.length < 1) allOk = false;
      });
      if (!allOk) {
        setError("err-slots", "Please choose at least one time slot for each week you joined.");
        return;
      }
      setError("err-slots", "");
      state.slots = collected;
      goTo("zoom");
      return;
    }

    if (step === "zoom") {
      var choice = document.querySelector("input[name='zoom']:checked");
      if (!choice) { setError("err-zoom", "Please make a selection."); return; }
      if (choice.value === "no") {
        var alt = document.getElementById("zoom-alt").value.trim();
        if (!alt) { setError("err-zoom", "Please tell us what you'll use instead."); return; }
        state.zoomAlt = alt;
      }
      setError("err-zoom", "");
      state.zoom = choice.value;
      goTo("review");
      return;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Dynamic slot rendering                                              */
  /* ------------------------------------------------------------------ */

  function renderSlotGroups() {
    slotGroupsEl.innerHTML = "";
    state.programs.forEach(function (key) {
      var program = PROGRAMS[key];
      if (!program || !program.slots || program.slots.length === 0) return; // nothing to schedule for this one

      var group = document.createElement("div");
      group.className = "slot-group";

      var title = document.createElement("p");
      title.className = "slot-group__title";
      title.textContent = program.label + " — " + program.range;
      group.appendChild(title);

      var sub = document.createElement("p");
      sub.className = "slot-group__sub";
      sub.textContent = "Choose 1–" + SLOT_MAX + " times you're free this week.";
      group.appendChild(sub);

      var grid = document.createElement("div");
      grid.className = "slot-grid";

      program.slots.forEach(function (slot, i) {
        var wrap = document.createElement("div");
        wrap.className = "choice slot-choice";

        var input = document.createElement("input");
        input.type = "checkbox";
        input.name = "slots-" + key;
        input.value = slot.id;
        input.id = "slot-" + key + "-" + i;

        var label = document.createElement("label");
        label.setAttribute("for", input.id);
        label.innerHTML =
          '<span class="choice-mark">' + String.fromCharCode(65 + (i % 26)) + '</span>' +
          '<span class="choice-body">' +
            '<span class="choice-title">' + slot.date + '</span>' +
            '<span class="choice-meta">' + slot.time + '</span>' +
          '</span>';

        input.addEventListener("change", function () {
          var checkedInGroup = document.querySelectorAll("input[name='slots-" + key + "']:checked");
          if (checkedInGroup.length > SLOT_MAX) {
            input.checked = false;
            setError("err-slots", "You can choose up to " + SLOT_MAX + " times per week.");
          } else {
            setError("err-slots", "");
          }
        });

        wrap.appendChild(input);
        wrap.appendChild(label);
        grid.appendChild(wrap);
      });

      group.appendChild(grid);
      slotGroupsEl.appendChild(group);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Review + confirmation rendering                                     */
  /* ------------------------------------------------------------------ */

  function slotLabel(programKey, slotId) {
    var program = PROGRAMS[programKey];
    var found = program.slots.filter(function (s) { return s.id === slotId; })[0];
    return found ? found.date + ", " + found.time : slotId;
  }

  function renderReview() {
    reviewListEl.innerHTML = "";

    var rows = [];
    rows.push(["Program(s)", state.programs.map(function (k) { return PROGRAMS[k].label; }).join(" + "), "welcome"]);
    rows.push([page2Question || "Additional question", state.page2Answer || "—", "programs"]);
    rows.push([page3Question || "Email (additional)", state.page3Email || "—", "page3email"]);
    rows.push(["Name", state.firstName + " " + state.lastName, "first-name"]);
    rows.push(["Email", state.email, "email"]);

    state.programs.forEach(function (key) {
      var ids = state.slots[key] || [];
      var text = ids.map(function (id) { return slotLabel(key, id); }).join("; ");
      rows.push([PROGRAMS[key].label + " times", text || "—", "slots"]);
    });

    rows.push(["Zoom access", state.zoom === "yes" ? "Yes" : ("No — " + state.zoomAlt), "zoom"]);

    rows.forEach(function (row) {
      var dt = document.createElement("dt");
      dt.textContent = row[0];
      var dd = document.createElement("dd");
      dd.textContent = row[1];
      var edit = document.createElement("span");
      edit.className = "edit-link";
      edit.textContent = "Edit";
      edit.addEventListener("click", function () { goTo(row[2]); });
      dd.appendChild(edit);

      var rowEl = document.createElement("div");
      rowEl.className = "review-row";
      rowEl.appendChild(dt);
      rowEl.appendChild(dd);
      reviewListEl.appendChild(rowEl);
    });
  }

  function renderDone() {
    document.getElementById("done-name").textContent = state.firstName || "friend";
  }

  /* ------------------------------------------------------------------ */
  /* Submission — posts to the Google Sheet web app (gas/Code.gs).       */
  /* Content-Type text/plain avoids a CORS preflight, which Apps Script  */
  /* web apps don't answer. With SHEET_WEB_APP_URL left blank, submission */
  /* just logs locally so the flow stays testable before it's deployed.  */
  /* ------------------------------------------------------------------ */

  function submitRegistration() {
    var payload = Object.assign({}, state, { submittedAt: new Date().toISOString() });
    var submitBtn = document.getElementById("submit-btn");

    try { console.log("[CodePath volunteer registration]", payload); } catch (e) { /* no console */ }

    if (!SHEET_WEB_APP_URL) {
      // Demo mode: no backend configured yet.
      clearDraft();
      goTo("done");
      return;
    }

    setError("err-review", "");
    submitBtn.disabled = true;
    submitBtn.textContent = "Submitting…";

    fetch(SHEET_WEB_APP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (json && json.ok === false) throw new Error(json.error || "Unknown error");
        clearDraft();
        goTo("done");
      })
      .catch(function (err) {
        setError("err-review", "We couldn't save your registration (" + err.message + "). Please try again.");
      })
      .finally(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = "Submit registration";
      });
  }

  /* ------------------------------------------------------------------ */
  /* Welcome-screen program cards + the "programs" step's checkboxes —   */
  /* both are rendered from the same program list (either the built-in   */
  /* default below, or whatever the Google Sheet returns), so they never */
  /* get out of sync and new/edited/removed programs "just work".        */
  /* ------------------------------------------------------------------ */

  var programListEl = document.getElementById("program-list");
  var programChoiceListEl = document.getElementById("program-choice-list");
  var page2ChoiceListEl = document.getElementById("page2-choice-list");
  var page2TitleEl = document.getElementById("q-programs-title");
  var page2Question = ""; // kept for the Review screen's row label
  var welcomeCta = document.getElementById("welcome-cta");
  var welcomeCtaHint = document.getElementById("welcome-cta-hint");
  var welcomeTitleEl = document.getElementById("welcome-title");
  var welcomeLedeEl = document.getElementById("welcome-lede");

  var PROGRAM_ICONS = ["📄", "🤝", "🎓", "💻", "📚", "✏️", "🎯"];

  function escapeHtml(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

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

  // Click/keyboard handling is delegated (not attached per-card) because
  // the cards are rebuilt whenever fresh Sheet content comes in.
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
        icon.textContent = PROGRAM_ICONS[i % PROGRAM_ICONS.length]; // no icon set — auto-assigned by position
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
    list.forEach(function (p, i) {
      var status = String(p.status || "Open").trim();
      var lower = status.toLowerCase();
      var closed = lower === "closed";
      var waitlist = lower === "waitlist";

      var wrap = document.createElement("div");
      wrap.className = "choice" + (closed ? " is-closed" : "");

      var input = document.createElement("input");
      input.type = "checkbox";
      input.id = "program-" + p.key;
      input.name = "program";
      input.value = p.key;
      if (closed) input.disabled = true;
      else if (prevChecked[p.key]) input.checked = true;

      var badgeHtml = waitlist
        ? ' <span class="status-badge status-badge--waitlist">Waitlist</span>'
        : closed ? ' <span class="status-badge status-badge--closed">Closed</span>' : '';

      var label = document.createElement("label");
      label.setAttribute("for", input.id);
      label.innerHTML =
        '<span class="choice-mark">' + String.fromCharCode(65 + (i % 26)) + '</span>' +
        '<span class="choice-body">' +
          '<span class="choice-title">' + escapeHtml(p.title) + badgeHtml + '</span>' +
          '<span class="choice-meta">' + escapeHtml(p.date || "") + '</span>' +
        '</span>';

      wrap.appendChild(input);
      wrap.appendChild(label);
      programChoiceListEl.appendChild(wrap);
    });
  }

  // Renders the "Page 2" sheet-driven question: A2 is the question text,
  // B2:B (down to the last filled cell) are the single-choice options.
  function renderPage2Choices(data) {
    if (!data) return;
    page2Question = String(data.question || "").trim();
    if (page2TitleEl && page2Question) page2TitleEl.textContent = page2Question;
    if (!page2ChoiceListEl) return;

    var prevChecked = null;
    document.querySelectorAll("input[name='page2choice']:checked").forEach(function (box) {
      prevChecked = box.value;
    });

    page2ChoiceListEl.innerHTML = "";
    (data.options || []).forEach(function (opt, i) {
      var wrap = document.createElement("div");
      wrap.className = "choice";

      var input = document.createElement("input");
      input.type = "radio";
      input.id = "page2-" + i;
      input.name = "page2choice";
      input.value = opt;
      if (prevChecked === opt) input.checked = true;

      var label = document.createElement("label");
      label.setAttribute("for", input.id);
      label.innerHTML =
        '<span class="choice-mark">' + String.fromCharCode(65 + (i % 26)) + '</span>' +
        '<span class="choice-body"><span class="choice-title">' + escapeHtml(opt) + '</span></span>';

      wrap.appendChild(input);
      wrap.appendChild(label);
      page2ChoiceListEl.appendChild(wrap);
    });
  }

  var DEFAULT_PAGE2 = {
    question: "Which Fall 2026 opportunity would you like to join?",
    options: ["Resume Review Week", "Mentorship Week"]
  };

  var page3TitleEl = document.getElementById("q-page3-title");
  var page3SubEl = document.getElementById("q-page3-sub");
  var page3Question = ""; // kept for the Review screen's row label

  // Renders the "Page 3" sheet-driven email question: A2 is the question
  // text, A3 is the supporting note shown underneath it.
  function renderPage3Content(data) {
    if (!data) return;
    page3Question = String(data.question || "").trim();
    if (page3TitleEl && page3Question) page3TitleEl.textContent = page3Question;
    if (page3SubEl) page3SubEl.textContent = data.note || "";
  }

  var DEFAULT_PAGE3 = {
    question: "What's your email address?",
    note: "We'll keep you posted using this email."
  };

  var questionsChoiceListEl = document.getElementById("questions-choice-list");
  var questionsTitleEl = document.getElementById("q-questions-title");
  var questionsQuestion = ""; // kept for a future Review-screen row, if this branch ever needs one

  // Renders the "Questions" sheet-driven question (first-timer branch only):
  // A1 is the question text, A2:A (down to the last filled cell) are the
  // single-choice options.
  function renderQuestionsChoices(data) {
    if (!data) return;
    questionsQuestion = String(data.question || "").trim();
    if (questionsTitleEl && questionsQuestion) questionsTitleEl.textContent = questionsQuestion;
    if (!questionsChoiceListEl) return;

    var prevChecked = null;
    document.querySelectorAll("input[name='questionschoice']:checked").forEach(function (box) {
      prevChecked = box.value;
    });

    questionsChoiceListEl.innerHTML = "";
    (data.options || []).forEach(function (opt, i) {
      var wrap = document.createElement("div");
      wrap.className = "choice";

      var input = document.createElement("input");
      input.type = "radio";
      input.id = "questions-" + i;
      input.name = "questionschoice";
      input.value = opt;
      if (prevChecked === opt) input.checked = true;

      var label = document.createElement("label");
      label.setAttribute("for", input.id);
      label.innerHTML =
        '<span class="choice-mark">' + String.fromCharCode(65 + (i % 26)) + '</span>' +
        '<span class="choice-body"><span class="choice-title">' + escapeHtml(opt) + '</span></span>';

      wrap.appendChild(input);
      wrap.appendChild(label);
      questionsChoiceListEl.appendChild(wrap);
    });
  }

  var DEFAULT_QUESTIONS = {
    question: "Have you volunteered with CodePath before?",
    options: ["Yes", "No"]
  };

  // Ending Screen 1/2/3 — sheet-driven, terminal (or near-terminal) screens
  // for the first-timer branch. Each tab is read the same way: A1 = title,
  // A2 = the message shown under it.
  var endingEls = {
    ending1: { title: document.getElementById("ending1-title"), message: document.getElementById("ending1-message") },
    ending2: { title: document.getElementById("ending2-title"), message: document.getElementById("ending2-message") },
    ending3: { title: document.getElementById("ending3-title"), message: document.getElementById("ending3-message") }
  };

  function renderEndingScreen(key, data) {
    if (!data) return;
    var els = endingEls[key];
    if (!els) return;
    if (els.title && data.title) els.title.textContent = data.title;
    if (els.message) els.message.textContent = data.message || "";
  }

  var DEFAULT_ENDING1 = {
    title: "Thanks for your interest!",
    message: "We'll be in touch with more ways to get involved."
  };
  var DEFAULT_ENDING2 = {
    title: "Great — let's get you set up.",
    message: "Just a couple more details before we finish up."
  };
  var DEFAULT_ENDING3 = {
    title: "You're all set!",
    message: "Thanks for your interest in volunteering with CodePath."
  };

  // Parses "Mon, Oct 26 – Fri, Oct 30" into 5 weekday slot groups by reading
  // the real calendar forward from the start date (so slot dates are always
  // correct even if a sheet typo gets the weekday abbreviation wrong).
  var MONTHS_ = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  var WEEKDAY_ = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function buildWeekFromRange(rangeText) {
    if (!rangeText) return null;
    var startPart = rangeText.split(/[–—-]/)[0];
    var m = /([A-Za-z]{3})\s+(\d{1,2})/.exec(startPart);
    if (!m || MONTHS_[m[1]] === undefined) return null;

    var year = new Date().getFullYear();
    var start = new Date(year, MONTHS_[m[1]], parseInt(m[2], 10));
    var days = [];
    for (var i = 0; i < 5; i++) {
      var d = new Date(start.getTime());
      d.setDate(start.getDate() + i);
      days.push({
        key: "d" + i,
        date: WEEKDAY_[d.getDay()] + ", " + d.toLocaleString("en-US", { month: "short" }) + " " + d.getDate()
      });
    }
    return buildWeek(days);
  }

  // Rebuilds everything that depends on the current list of programs: the
  // welcome cards, the "programs" step checkboxes, and the slot data each
  // selected program will offer on the "slots" step.
  function applyProgramList(list) {
    var next = {};
    list.forEach(function (p) {
      if (String(p.status || "Open").trim().toLowerCase() === "closed") return; // nothing to schedule for a closed program
      next[p.key] = {
        key: p.key,
        label: p.title,
        range: p.date || "",
        slots: buildWeekFromRange(p.date) || []
      };
    });
    PROGRAMS = next;

    renderProgramChoices(list);
    renderProgramCards(list);
    syncProgramCards();
  }

  var DEFAULT_PROGRAM_LIST = [
    {
      key: "resume", status: "Open", title: "Resume Review Week", date: "Mon, Oct 26 – Fri, Oct 30",
      description: "A one-hour commitment to meet two students (30 minutes each) and give feedback on their resumes. CodePath provides checklists and feedback guides."
    },
    {
      key: "mentorship", status: "Open", title: "Mentorship Week", date: "Mon, Nov 2 – Fri, Nov 6",
      description: "A one-hour commitment to meet two students (30 minutes each) for informal career conversations. We provide a guide to help structure each session."
    }
  ];

  // Polls the Apps Script backend's "Page 1" tab (see gas/Code.gs) so edits
  // in the Sheet show up here without a deploy. Silently does nothing if
  // SHEET_WEB_APP_URL isn't set yet, or if a check fails (keeps whatever
  // content is already showing rather than blanking the page).
  var SHEET_CONTENT_POLL_MS = 30000; // assumption: check every 30s — tell me if you want it faster/slower

  // Remembers the last successful sheet sync in this browser, so a repeat
  // visitor sees the synced content immediately on load instead of a brief
  // flash of the hardcoded DEFAULT_PROGRAM_LIST while the first fetch is
  // still in flight.
  var SHEET_CACHE_KEY = "cp-volunteer-sheet-cache-v1";

  function saveSheetCache(data) {
    try {
      localStorage.setItem(SHEET_CACHE_KEY, JSON.stringify(data));
    } catch (e) { /* storage unavailable (private window, quota, etc.) — fine to skip */ }
  }

  function loadSheetCache() {
    try {
      var raw = localStorage.getItem(SHEET_CACHE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.programs)) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function applySheetData(data) {
    if (!data || data.ok === false || !Array.isArray(data.programs)) return;
    if (data.headline && welcomeTitleEl) welcomeTitleEl.textContent = data.headline;
    if (data.lede && welcomeLedeEl) welcomeLedeEl.textContent = data.lede;
    applyProgramList(data.programs);
    if (data.page2 && data.page2.question) renderPage2Choices(data.page2);
    if (data.page3 && data.page3.question) renderPage3Content(data.page3);
    if (data.questions && data.questions.question) renderQuestionsChoices(data.questions);
    if (data.ending1) renderEndingScreen("ending1", data.ending1);
    if (data.ending2) renderEndingScreen("ending2", data.ending2);
    if (data.ending3) renderEndingScreen("ending3", data.ending3);
  }

  function pollSheetContent() {
    if (!SHEET_WEB_APP_URL) return;
    var sep = SHEET_WEB_APP_URL.indexOf("?") > -1 ? "&" : "?";
    fetch(SHEET_WEB_APP_URL + sep + "action=content&t=" + Date.now())
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data || data.ok === false || !Array.isArray(data.programs)) return;
        applySheetData(data);
        saveSheetCache(data); // remember this as the last-known-good sync
      })
      .catch(function () { /* offline, blocked, or not deployed yet — keep showing the last known content */ });
  }

  /* ------------------------------------------------------------------ */
  /* "Email support" pill — shows the address instead of trying to open  */
  /* a mail app (mailto: links don't reliably open anything for every    */
  /* visitor). Also offers a copy-to-clipboard convenience.               */
  /* ------------------------------------------------------------------ */

  var emailPill = document.getElementById("email-support-pill");
  var emailLabel = document.getElementById("email-support-label");

  if (emailPill && emailLabel) {
    emailPill.addEventListener("click", function () {
      var email = emailPill.getAttribute("data-email");
      try {
        navigator.clipboard.writeText(email).then(function () {
          emailLabel.textContent = "Copied: " + email;
        }, function () {
          emailLabel.textContent = email; // clipboard denied — still show the address
        });
      } catch (e) {
        emailLabel.textContent = email; // clipboard unavailable — still show the address
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Selection review pop-up — shown from the welcome screen before      */
  /* moving on to the Programs step, so people can double-check what     */
  /* they picked.                                                         */
  /* ------------------------------------------------------------------ */

  var reviewModal = document.getElementById("review-modal");
  var reviewModalList = document.getElementById("review-modal-list");
  var reviewModalClose = document.getElementById("review-modal-close");
  var reviewModalEdit = document.getElementById("review-modal-edit");
  var reviewModalProceed = document.getElementById("review-modal-proceed");
  var reviewModalLastFocus = null;

  function openReviewModal() {
    if (!reviewModal) { goTo("programs"); return; } // modal missing for some reason — don't block the flow

    var checked = Array.prototype.slice.call(document.querySelectorAll("input[name='program']:checked"));
    if (checked.length === 0) {
      syncProgramCards(); // nothing selected — surface the usual hint instead of an empty pop-up
      return;
    }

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
    if (reviewModalLastFocus && typeof reviewModalLastFocus.focus === "function") {
      reviewModalLastFocus.focus();
    }
  }

  if (reviewModalClose) reviewModalClose.addEventListener("click", closeReviewModal);
  if (reviewModalEdit) reviewModalEdit.addEventListener("click", closeReviewModal);
  if (reviewModalProceed) {
    reviewModalProceed.addEventListener("click", function () {
      // The "programs" step no longer shows these checkboxes (it now shows
      // the Page 2 question instead), so capture the selection here, at the
      // moment it's confirmed.
      state.programs = Array.prototype.slice.call(document.querySelectorAll("input[name='program']:checked")).map(function (i) { return i.value; });
      closeReviewModal();
      goTo("programs");
    });
  }
  if (reviewModal) {
    reviewModal.addEventListener("click", function (e) {
      if (e.target === reviewModal) closeReviewModal(); // backdrop click = cancel
    });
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

    if (action === "next") { validateAndAdvance(actionEl.getAttribute("data-step")); return; }

    if (action === "next-nav") {
      var idx = STEPS.indexOf(current);
      if (current === "welcome") { openReviewModal(); return; }
      if (COUNTED.indexOf(current) > -1 && current !== "review") { validateAndAdvance(current); return; }
      return;
    }

    if (action === "prev") {
      var i = STEPS.indexOf(current);
      if (i > 1) goTo(STEPS[i - 1]);
      return;
    }

    if (action === "submit") { submitRegistration(); return; }

    if (action === "restart") {
      e.preventDefault();
      state = { programs: [], page2Answer: "", page3Email: "", questionsAnswer: "", firstName: "", lastName: "", email: "", slots: {}, zoom: "", zoomAlt: "" };
      document.querySelectorAll("input[type='checkbox'], input[type='radio']").forEach(function (i) { i.checked = false; });
      document.querySelectorAll("input[type='text'], input[type='email'], textarea").forEach(function (i) { i.value = ""; });
      document.getElementById("zoom-alt-wrap").hidden = true;
      clearDraft();
      syncProgramCards();
      goTo("welcome");
      return;
    }
  });

  // Show/hide the Zoom alternative field.
  document.addEventListener("change", function (e) {
    if (e.target.name === "zoom") {
      document.getElementById("zoom-alt-wrap").hidden = (e.target.value !== "no");
    }
    if (e.target.name === "program") {
      syncProgramCards();
    }
  });

  // Enter-to-advance, mirroring the typeform the design is based on.
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    if (e.target.tagName === "TEXTAREA") return; // allow newlines
    var screen = screens[current];
    if (!screen) return;
    var btn = screen.querySelector("[data-action='next'], [data-action='submit']");
    if (btn) { e.preventDefault(); btn.click(); }
  });

  /* ------------------------------------------------------------------ */
  /* Boot                                                                 */
  /* ------------------------------------------------------------------ */

  // Show the last-synced sheet content immediately if we have it cached from
  // a previous visit, so there's no flash of the hardcoded fallback list —
  // then refresh from the network right after.
  var cachedSheetData = SHEET_WEB_APP_URL ? loadSheetCache() : null;
  renderPage2Choices(DEFAULT_PAGE2); // sane fallback, overwritten once the sheet syncs (if it includes page2)
  renderPage3Content(DEFAULT_PAGE3); // sane fallback, overwritten once the sheet syncs (if it includes page3)
  renderQuestionsChoices(DEFAULT_QUESTIONS); // sane fallback for the first-timer branch question
  renderEndingScreen("ending1", DEFAULT_ENDING1);
  renderEndingScreen("ending2", DEFAULT_ENDING2);
  renderEndingScreen("ending3", DEFAULT_ENDING3);
  if (cachedSheetData) {
    applySheetData(cachedSheetData);
  } else {
    applyProgramList(DEFAULT_PROGRAM_LIST);
  }
  loadDraft();
  updateProgress();

  if (SHEET_WEB_APP_URL) {
    pollSheetContent();
    setInterval(pollSheetContent, SHEET_CONTENT_POLL_MS);
  }
})();
