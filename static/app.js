/**
 * Aadukalam Sports Arena - frontend application.
 * Vanilla JS + Fetch API. No frameworks.
 */

(() => {
  "use strict";

  const state = {
    courts: [],
    selectedCourtId: null,
    selectedDate: "",
    selectedStartHour: null,
    hours: 1,
    currentUser: null,
    slots: [],
    quote: null,
    loadingQuote: false,
  };

  const el = {
    courtSelect: document.getElementById("court-select"),
    dateInput: document.getElementById("date-input"),
    hoursSelect: document.getElementById("hours-select"),
    slots: document.getElementById("slots"),
    bookBtn: document.getElementById("book-btn"),
    message: document.getElementById("message"),
    myBookings: document.getElementById("my-bookings"),
    userInfo: document.getElementById("user-info"),
    logoutBtn: document.getElementById("logout-btn"),
    loginNavBtn: document.getElementById("login-nav-btn"),
    loginForm: document.getElementById("login-form"),
    registerForm: document.getElementById("register-form"),
    loginMessage: document.getElementById("login-message"),
    registerMessage: document.getElementById("register-message"),
    sportFilter: document.getElementById("sport-filter"),
    courtsGrid: document.getElementById("courts-grid"),
    courtsLoading: document.getElementById("courts-loading"),
    quoteEmpty: document.getElementById("quote-empty"),
    quoteDetails: document.getElementById("quote-details"),
    quoteCourt: document.getElementById("quote-court"),
    quoteDate: document.getElementById("quote-date"),
    quoteTime: document.getElementById("quote-time"),
    quoteLines: document.getElementById("quote-lines"),
    quoteSubtotal: document.getElementById("quote-subtotal"),
    quoteGst: document.getElementById("quote-gst"),
    quoteTotal: document.getElementById("quote-total"),
    selectedSlotDisplay: document.getElementById("selected-slot-display"),
    refreshBookingsBtn: document.getElementById("refresh-bookings-btn"),
    staffNavLink: document.getElementById("staff-nav-link"),
    staffDashboard: document.getElementById("staff-dashboard"),
    adminDate: document.getElementById("admin-date"),
    adminLoadBtn: document.getElementById("admin-load-btn"),
    adminBookingsBody: document.getElementById("admin-bookings-body"),
    adminMessage: document.getElementById("admin-message"),
    navToggle: document.getElementById("nav-toggle"),
    mainNav: document.getElementById("main-nav"),
    tabLogin: document.getElementById("tab-login"),
    tabRegister: document.getElementById("tab-register"),
    tabStaffLogin: document.getElementById("tab-staff-login"),
    loginPanel: document.getElementById("login-panel"),
    registerPanel: document.getElementById("register-panel"),
    staffLoginPanel: document.getElementById("staff-login-panel"),
    staffLoginForm: document.getElementById("staff-login-form"),
    staffLoginMessage: document.getElementById("staff-login-message"),
  };

  function setMessage(target, text, type) {
    if (!target) return;
    target.textContent = text || "";
    target.className = "message" + (type ? " message-" + type : "");
  }
  function clearMessage(target) { setMessage(target, "", ""); }
  function showLoading(target, text) { setMessage(target, text || "Loading...", "loading"); }

  function pad2(n) { return String(n).padStart(2, "0"); }

  function formatTimeRange(startHour, hours) {
    const start = Number(startHour);
    const duration = Number(hours);
    if (!Number.isInteger(start) || !Number.isInteger(duration)) return "-";
    return pad2(start) + ":00-" + pad2(start + duration) + ":00";
  }

  function safeSlotLabel(hour) {
    if (typeof slotLabel === "function") return slotLabel(hour);
    const h = Number(hour);
    return pad2(h) + ":00-" + pad2(h + 1) + ":00";
  }

  function safeFormatRupees(amount) {
    if (typeof formatRupees === "function") return formatRupees(amount);
    const n = Number(amount);
    if (!Number.isFinite(n)) return "₹0";
    return "₹" + Math.round(n).toLocaleString("en-IN");
  }

  function safeTodayISO() {
    if (typeof todayISO === "function") return todayISO();
    const now = new Date();
    return now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
  }

  async function apiFetch(url, options) {
    const opts = Object.assign({ headers: {} }, options || {});
    opts.headers = Object.assign({ "Accept": "application/json" }, opts.headers || {});
    if (opts.body && !opts.headers["Content-Type"]) {
      opts.headers["Content-Type"] = "application/json";
    }
    const response = await fetch(url, opts);
    let data = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await response.json();
    } else {
      const text = await response.text();
      try { data = JSON.parse(text); } catch (_e) { data = { error: text || "Unexpected server response." }; }
    }
    return { response, data };
  }

  function extractErrorMessage(data, fallback) {
    if (!data || typeof data !== "object") return fallback || "Something went wrong.";
    if (typeof data.error === "string" && data.error) {
      if (data.details && typeof data.details === "object") {
        const detailParts = Object.values(data.details).filter((v) => typeof v === "string" && v);
        if (detailParts.length > 0) return data.error + ": " + detailParts.join(" ");
      }
      return data.error;
    }
    return fallback || "Something went wrong.";
  }

  function scrollToId(id) {
    const node = document.getElementById(id);
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  // ---------------------------
  // Auth
  // ---------------------------
  function renderAuthState() {
    if (!el.userInfo) return;
    el.userInfo.textContent = "";

    if (state.currentUser) {
      const greeting = document.createElement("span");
      greeting.className = "user-greeting";
      greeting.textContent = "Hi, " + state.currentUser.name;

      const roleBadge = document.createElement("span");
      roleBadge.className = "role-badge " + (state.currentUser.role === "staff" ? "role-staff" : "role-customer");
      roleBadge.textContent = state.currentUser.role === "staff" ? "Staff" : "Customer";

      el.userInfo.appendChild(greeting);
      el.userInfo.appendChild(roleBadge);
      if (el.logoutBtn) el.logoutBtn.style.display = "inline-flex";
    } else {
      const greeting = document.createElement("span");
      greeting.className = "user-greeting";
      greeting.textContent = "Guest";

      const loginLink = document.createElement("a");
      loginLink.className = "btn btn-ghost btn-small";
      loginLink.href = "#auth-section";
      loginLink.id = "login-nav-btn";
      loginLink.textContent = "Login";

      el.userInfo.appendChild(greeting);
      el.userInfo.appendChild(loginLink);
      if (el.logoutBtn) el.logoutBtn.style.display = "none";
    }

    const isStaff = !!(state.currentUser && state.currentUser.role === "staff");
    if (el.staffNavLink) el.staffNavLink.style.display = isStaff ? "inline-flex" : "none";
    if (el.staffDashboard) el.staffDashboard.style.display = isStaff ? "block" : "none";
  }

  async function loadCurrentUser() {
    try {
      const { response, data } = await apiFetch("/api/auth/me");
      if (!response.ok) {
        state.currentUser = null;
      } else {
        state.currentUser = data && data.user ? data.user : null;
      }
    } catch (_err) {
      state.currentUser = null;
    }
    renderAuthState();
  }

  async function handleLogout() {
    clearMessage(el.message);
    try {
      const { response, data } = await apiFetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        setMessage(el.message, extractErrorMessage(data, "Could not log out."), "error");
        return;
      }
      state.currentUser = null;
      renderAuthState();
      setMessage(el.message, "You have been logged out.", "success");
      await loadMyBookings();
      renderAdminEmpty("Staff access required.");
    } catch (_err) {
      setMessage(el.message, "Could not connect to the server. Please try again.", "error");
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    clearMessage(el.loginMessage);

    const email = (document.getElementById("login-email").value || "").trim();
    const password = document.getElementById("login-password").value || "";

    const details = {};
    if (!email) details.email = "Email is required.";
    if (!password) details.password = "Password is required.";
    if (Object.keys(details).length > 0) {
      setMessage(el.loginMessage, "Validation failed: " + Object.values(details).join(" "), "error");
      return;
    }

    showLoading(el.loginMessage, "Logging in...");
    try {
      const { response, data } = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email, password: password }),
      });
      if (!response.ok) {
        setMessage(el.loginMessage, extractErrorMessage(data, "Login failed."), "error");
        return;
      }
      state.currentUser = data.user || null;
      renderAuthState();
      setMessage(el.loginMessage, "Login successful. Welcome back!", "success");
      clearMessage(el.message);
      await loadMyBookings();
      if (state.currentUser && state.currentUser.role === "staff") {
        await loadAdminBookings();
        scrollToId("staff-dashboard");
      }
    } catch (_err) {
      setMessage(el.loginMessage, "Could not connect to the server. Please try again.", "error");
    }
  }

  async function handleStaffLogin(event) {
    event.preventDefault();
    clearMessage(el.staffLoginMessage);

    const emailEl = document.getElementById("staff-login-email");
    const passwordEl = document.getElementById("staff-login-password");
    const email = ((emailEl && emailEl.value) || "").trim();
    const password = (passwordEl && passwordEl.value) || "";

    const details = {};
    if (!email) details.email = "Email is required.";
    if (!password) details.password = "Password is required.";
    if (Object.keys(details).length > 0) {
      setMessage(el.staffLoginMessage, "Validation failed: " + Object.values(details).join(" "), "error");
      return;
    }

    showLoading(el.staffLoginMessage, "Logging in...");
    try {
      const { response, data } = await apiFetch("/api/auth/staff/login", {
        method: "POST",
        body: JSON.stringify({ email: email, password: password }),
      });
      if (!response.ok) {
        setMessage(el.staffLoginMessage, extractErrorMessage(data, "Login failed."), "error");
        return;
      }

      const user = data.user || null;
      if (!user || user.role !== "staff") {
        setMessage(el.staffLoginMessage, "Staff access required. Please use a staff account.", "error");
        return;
      }

      state.currentUser = user;
      renderAuthState();
      setMessage(el.staffLoginMessage, "Staff login successful. Redirecting to dashboard...", "success");
      clearMessage(el.message);
      await loadMyBookings();
      await loadAdminBookings();
      scrollToId("staff-dashboard");
    } catch (_err) {
      setMessage(el.staffLoginMessage, "Could not connect to the server. Please try again.", "error");
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    clearMessage(el.registerMessage);

    const name = (document.getElementById("register-name").value || "").trim();
    const email = (document.getElementById("register-email").value || "").trim();
    const password = document.getElementById("register-password").value || "";

    const details = {};
    if (!name) details.name = "Name is required.";
    else if (name.length < 2 || name.length > 60) details.name = "Name must be between 2 and 60 characters.";
    if (!email) details.email = "Email is required.";
    if (!password) details.password = "Password is required.";
    else {
      if (password.length < 8) details.password = "Password must be at least 8 characters long.";
      const hasLetter = /[A-Za-z]/.test(password);
      const hasDigit = /[0-9]/.test(password);
      if (!hasLetter || !hasDigit) details.password = "Password must contain at least one letter and one digit.";
    }
    if (Object.keys(details).length > 0) {
      setMessage(el.registerMessage, "Validation failed: " + Object.values(details).join(" "), "error");
      return;
    }

    showLoading(el.registerMessage, "Creating your account...");
    try {
      const { response, data } = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: name, email: email, password: password }),
      });
      if (!response.ok) {
        setMessage(el.registerMessage, extractErrorMessage(data, "Registration failed."), "error");
        return;
      }
      state.currentUser = data.user || null;
      renderAuthState();
      setMessage(el.registerMessage, "Account created. You are now logged in.", "success");
      el.registerForm.reset();
      await loadMyBookings();
    } catch (_err) {
      setMessage(el.registerMessage, "Could not connect to the server. Please try again.", "error");
    }
  }

  // ---------------------------
  // Courts
  // ---------------------------
  function sportIcon(sport) {
    const s = String(sport || "").toLowerCase();
    if (s === "football") {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M12 3v4l3 2 4-1M12 7 9 9l-4-1M9 9l1 4-2 3M10 13h4M15 9l-1 4 2 3M12 21v-4l-2-1M12 17l2-1"/></svg>';
    }
    if (s === "badminton") {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m7 7 10 10M9 3l2 2M5 5l2 2M3 9l2 2M14 14l3 7 1-4 4-1-8-2Z"/></svg>';
    }
    if (s === "cricket") {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m6 18 8-8M8 20l8-8M14.5 5.5l4 4M4 16l4 4"/><circle cx="17" cy="7" r="2.5"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/></svg>';
  }

  function sportImage(sport) {
    const s = String(sport || "").toLowerCase();
    if (s === "football") {
      return "https://images.unsplash.com/photo-1529900748604-07564a03e7a6?auto=format&fit=crop&w=1200&q=80";
    }
    if (s === "badminton") {
      return "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1200&q=80";
    }
    if (s === "cricket") {
      return "https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1200&q=80";
    }
    return "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=80";
  }

  function renderCourts() {
    if (!el.courtsGrid) return;
    el.courtsGrid.textContent = "";

    const filter = (el.sportFilter && el.sportFilter.value) ? el.sportFilter.value.toLowerCase() : "";
    const courts = state.courts.filter((c) => {
      if (!filter) return true;
      return String(c.sport || "").toLowerCase() === filter;
    });

    if (courts.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No courts available for this filter.";
      el.courtsGrid.appendChild(empty);
      return;
    }

    courts.forEach((court) => {
      const card = document.createElement("article");
      card.className = "court-card";

      const media = document.createElement("div");
      media.className = "court-media";
      const img = document.createElement("img");
      img.src = sportImage(court.sport);
      img.alt = court.name + " - " + court.sport;
      img.loading = "lazy";
      media.appendChild(img);

      const badge = document.createElement("span");
      badge.className = "court-badge";
      badge.textContent = court.sport;
      media.appendChild(badge);

      const body = document.createElement("div");
      body.className = "court-body";

      const top = document.createElement("div");
      top.className = "court-top";

      const iconWrap = document.createElement("div");
      iconWrap.className = "court-icon";
      iconWrap.innerHTML = sportIcon(court.sport);

      const titleWrap = document.createElement("div");
      const nameEl = document.createElement("h3");
      nameEl.className = "court-name";
      nameEl.textContent = court.name;
      const sportEl = document.createElement("p");
      sportEl.className = "court-sport";
      sportEl.textContent = court.sport;
      titleWrap.appendChild(nameEl);
      titleWrap.appendChild(sportEl);

      top.appendChild(iconWrap);
      top.appendChild(titleWrap);

      const meta = document.createElement("div");
      meta.className = "court-meta";
      const price = document.createElement("div");
      price.className = "court-price";
      price.textContent = safeFormatRupees(court.price_per_hour);
      const priceUnit = document.createElement("span");
      priceUnit.className = "court-price-unit";
      priceUnit.textContent = " / hour";
      price.appendChild(priceUnit);

      const status = document.createElement("span");
      status.className = "court-status";
      status.textContent = "Available";

      meta.appendChild(price);
      meta.appendChild(status);

      const actions = document.createElement("div");
      actions.className = "court-actions";
      const bookBtn = document.createElement("button");
      bookBtn.type = "button";
      bookBtn.className = "btn btn-primary btn-small";
      bookBtn.textContent = "Book this court";
      bookBtn.addEventListener("click", () => {
        if (el.courtSelect) {
          el.courtSelect.value = String(court.id);
          state.selectedCourtId = Number(court.id);
        }
        scrollToId("book");
        loadSlots();
        updateQuote();
      });
      actions.appendChild(bookBtn);

      body.appendChild(top);
      body.appendChild(meta);
      body.appendChild(actions);

      card.appendChild(media);
      card.appendChild(body);
      el.courtsGrid.appendChild(card);
    });
  }

  function populateCourtSelect() {
    if (!el.courtSelect) return;
    el.courtSelect.textContent = "";

    if (state.courts.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No courts available";
      el.courtSelect.appendChild(opt);
      state.selectedCourtId = null;
      return;
    }

    state.courts.forEach((court) => {
      const opt = document.createElement("option");
      opt.value = String(court.id);
      opt.textContent = court.name + " (" + court.sport + " - " + safeFormatRupees(court.price_per_hour) + "/hr)";
      el.courtSelect.appendChild(opt);
    });

    if (!state.selectedCourtId || !state.courts.some((c) => Number(c.id) === Number(state.selectedCourtId))) {
      state.selectedCourtId = Number(state.courts[0].id);
    }
    el.courtSelect.value = String(state.selectedCourtId);
  }

  async function loadCourts() {
    if (el.courtsLoading) el.courtsLoading.style.display = "block";
    try {
      const { response, data } = await apiFetch("/api/courts");
      if (!response.ok) {
        throw new Error(extractErrorMessage(data, "Failed to load courts."));
      }
      state.courts = Array.isArray(data) ? data : [];
      populateCourtSelect();
      renderCourts();
      if (el.courtsLoading) el.courtsLoading.style.display = "none";
    } catch (err) {
      if (el.courtsLoading) {
        el.courtsLoading.textContent = "Could not load courts. Please refresh the page.";
        el.courtsLoading.style.display = "block";
      }
      if (el.courtSelect) {
        el.courtSelect.textContent = "";
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "Could not load courts";
        el.courtSelect.appendChild(opt);
      }
      console.error("loadCourts error:", err);
    }
  }

  // ---------------------------
  // Slots
  // ---------------------------
  function renderSlots() {
    if (!el.slots) return;
    el.slots.textContent = "";

    if (!state.slots || state.slots.length === 0) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "No slots to display.";
      el.slots.appendChild(p);
      return;
    }

    state.slots.forEach((slot) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "slot-btn";
      btn.dataset.hour = String(slot.hour);
      btn.textContent = safeSlotLabel(slot.hour);
      btn.setAttribute("aria-pressed", state.selectedStartHour === slot.hour ? "true" : "false");

      if (!slot.available) {
        btn.classList.add("slot-booked");
        btn.disabled = true;
        btn.title = "This slot is already booked";
      } else {
        btn.classList.add("slot-available");
        btn.title = "Select " + safeSlotLabel(slot.hour);
        btn.addEventListener("click", () => {
          state.selectedStartHour = Number(slot.hour);
          renderSlots();
          updateSelectedSlotDisplay();
          updateQuote();
        });
      }

      if (state.selectedStartHour === slot.hour) {
        btn.classList.add("slot-selected");
      }

      el.slots.appendChild(btn);
    });
  }

  function updateSelectedSlotDisplay() {
    if (!el.selectedSlotDisplay) return;
    if (state.selectedStartHour === null || state.selectedStartHour === undefined) {
      el.selectedSlotDisplay.textContent = "No slot selected";
      return;
    }
    el.selectedSlotDisplay.textContent = formatTimeRange(state.selectedStartHour, state.hours);
  }

  async function loadSlots() {
    if (!el.slots) return;
    const courtId = state.selectedCourtId;
    const date = state.selectedDate;

    if (!courtId || !date) {
      state.slots = [];
      el.slots.textContent = "";
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Select a court and date to see available slots.";
      el.slots.appendChild(p);
      return;
    }

    el.slots.textContent = "";
    const loading = document.createElement("p");
    loading.className = "muted";
    loading.textContent = "Loading slots...";
    el.slots.appendChild(loading);

    try {
      const { response, data } = await apiFetch("/api/courts/" + encodeURIComponent(courtId) + "/slots?date=" + encodeURIComponent(date));
      if (!response.ok) {
        state.slots = [];
        el.slots.textContent = "";
        const p = document.createElement("p");
        p.className = "muted error-text";
        p.textContent = extractErrorMessage(data, "Could not load slots.");
        el.slots.appendChild(p);
        return;
      }
      state.slots = Array.isArray(data.slots) ? data.slots : [];

      // If selected slot is no longer available, keep it selected but warn on book; or clear it.
      if (state.selectedStartHour !== null) {
        const selected = state.slots.find((s) => Number(s.hour) === Number(state.selectedStartHour));
        if (!selected) {
          state.selectedStartHour = null;
        }
      }

      renderSlots();
      updateSelectedSlotDisplay();
    } catch (_err) {
      state.slots = [];
      el.slots.textContent = "";
      const p = document.createElement("p");
      p.className = "muted error-text";
      p.textContent = "Could not connect to the server. Please try again.";
      el.slots.appendChild(p);
    }
  }

  // ---------------------------
  // Quote
  // ---------------------------
  function clearQuoteDisplay() {
    state.quote = null;
    if (el.quoteEmpty) el.quoteEmpty.style.display = "block";
    if (el.quoteDetails) el.quoteDetails.style.display = "none";
    if (el.quoteLines) el.quoteLines.textContent = "";
    if (el.quoteSubtotal) el.quoteSubtotal.textContent = "₹0";
    if (el.quoteGst) el.quoteGst.textContent = "₹0";
    if (el.quoteTotal) el.quoteTotal.textContent = "₹0";
    if (el.quoteCourt) el.quoteCourt.textContent = "-";
    if (el.quoteDate) el.quoteDate.textContent = "-";
    if (el.quoteTime) el.quoteTime.textContent = "-";
  }

  function renderQuote(quote) {
    if (!quote) {
      clearQuoteDisplay();
      return;
    }
    if (el.quoteEmpty) el.quoteEmpty.style.display = "none";
    if (el.quoteDetails) el.quoteDetails.style.display = "block";

    const court = state.courts.find((c) => Number(c.id) === Number(quote.court_id));
    if (el.quoteCourt) el.quoteCourt.textContent = court ? (court.name + " (" + court.sport + ")") : "Court #" + quote.court_id;
    if (el.quoteDate) el.quoteDate.textContent = quote.date || state.selectedDate || "-";
    if (el.quoteTime) el.quoteTime.textContent = formatTimeRange(quote.start_hour, quote.hours);

    if (el.quoteLines) {
      el.quoteLines.textContent = "";
      const lines = Array.isArray(quote.lines) ? quote.lines : [];
      lines.forEach((line) => {
        const tr = document.createElement("tr");

        const tdHour = document.createElement("td");
        tdHour.textContent = line.label || safeSlotLabel(line.hour);

        const tdBase = document.createElement("td");
        tdBase.textContent = safeFormatRupees(line.base);

        const tdExtras = document.createElement("td");
        const extras = [];
        if (Number(line.peak_extra) > 0) extras.push("Peak +" + safeFormatRupees(line.peak_extra));
        if (Number(line.weekend_extra) > 0) extras.push("Weekend +" + safeFormatRupees(line.weekend_extra));
        tdExtras.textContent = extras.length > 0 ? extras.join(", ") : "—";

        const tdTotal = document.createElement("td");
        tdTotal.className = "align-right";
        tdTotal.textContent = safeFormatRupees(line.line_total);

        tr.appendChild(tdHour);
        tr.appendChild(tdBase);
        tr.appendChild(tdExtras);
        tr.appendChild(tdTotal);
        el.quoteLines.appendChild(tr);
      });
    }

    if (el.quoteSubtotal) el.quoteSubtotal.textContent = safeFormatRupees(quote.subtotal);
    if (el.quoteGst) el.quoteGst.textContent = safeFormatRupees(quote.gst);
    if (el.quoteTotal) el.quoteTotal.textContent = safeFormatRupees(quote.total);
  }

  async function updateQuote() {
    clearMessage(el.message);
    const courtId = state.selectedCourtId;
    const date = state.selectedDate;
    const startHour = state.selectedStartHour;
    const hours = Number(state.hours);

    updateSelectedSlotDisplay();

    if (!courtId || !date || startHour === null || startHour === undefined || !Number.isInteger(hours)) {
      clearQuoteDisplay();
      return;
    }

    // Show loading indication in total
    if (el.quoteTotal) el.quoteTotal.textContent = "Loading...";
    if (el.quoteEmpty) el.quoteEmpty.style.display = "none";
    if (el.quoteDetails) el.quoteDetails.style.display = "block";
    if (el.quoteLines) el.quoteLines.textContent = "";
    if (el.quoteCourt) {
      const court = state.courts.find((c) => Number(c.id) === Number(courtId));
      el.quoteCourt.textContent = court ? (court.name + " (" + court.sport + ")") : "Court #" + courtId;
    }
    if (el.quoteDate) el.quoteDate.textContent = date;
    if (el.quoteTime) el.quoteTime.textContent = formatTimeRange(startHour, hours);
    if (el.quoteSubtotal) el.quoteSubtotal.textContent = "Loading...";
    if (el.quoteGst) el.quoteGst.textContent = "Loading...";

    try {
      const url = "/api/quote?court_id=" + encodeURIComponent(courtId) +
        "&date=" + encodeURIComponent(date) +
        "&start_hour=" + encodeURIComponent(startHour) +
        "&hours=" + encodeURIComponent(hours);
      const { response, data } = await apiFetch(url);
      if (!response.ok) {
        clearQuoteDisplay();
        setMessage(el.message, extractErrorMessage(data, "Could not calculate quote."), "error");
        return;
      }
      state.quote = data;
      renderQuote(data);
    } catch (_err) {
      clearQuoteDisplay();
      setMessage(el.message, "Could not connect to the server. Please try again.", "error");
    }
  }

  // ---------------------------
  // Booking
  // ---------------------------
  async function handleBook() {
    clearMessage(el.message);

    if (!state.currentUser) {
      setMessage(el.message, "Please log in to book a court.", "error");
      scrollToId("auth-section");
      return;
    }

    const courtId = Number(state.selectedCourtId);
    const date = state.selectedDate;
    const startHour = state.selectedStartHour;
    const hours = Number(state.hours);

    const details = [];
    if (!Number.isInteger(courtId) || courtId <= 0) details.push("Please select a court.");
    if (!date) details.push("Please select a date.");
    if (startHour === null || startHour === undefined) details.push("Please select an available slot.");
    if (!Number.isInteger(hours) || hours < 1 || hours > 3) details.push("Please select a valid duration.");

    if (details.length > 0) {
      setMessage(el.message, "Validation failed: " + details.join(" "), "error");
      return;
    }

    // Confirm slot still available in UI (server enforces too)
    const selectedSlot = state.slots.find((s) => Number(s.hour) === Number(startHour));
    if (selectedSlot && !selectedSlot.available) {
      setMessage(el.message, "That slot is no longer available. Please choose another slot.", "error");
      return;
    }

    // Check contiguous availability for multi-hour booking
    for (let i = 0; i < hours; i++) {
      const h = startHour + i;
      const slot = state.slots.find((s) => Number(s.hour) === h);
      if (!slot) {
        if (startHour + hours > 22) {
          setMessage(el.message, "Validation failed: Booking must end by 22:00.", "error");
          return;
        }
      } else if (!slot.available) {
        setMessage(el.message, "One or more selected hours are already booked. Please choose a different slot or duration.", "error");
        return;
      }
    }

    el.bookBtn.disabled = true;
    showLoading(el.message, "Booking your slot...");
    try {
      const { response, data } = await apiFetch("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          court_id: courtId,
          date: date,
          start_hour: Number(startHour),
          hours: hours,
        }),
      });

      if (!response.ok) {
        setMessage(el.message, extractErrorMessage(data, "Booking failed."), "error");
        // Reload slots in case of conflict
        await loadSlots();
        await updateQuote();
        return;
      }

      const booking = data.booking || {};
      const courtName = booking.court_name || "Court";
      const timeRange = formatTimeRange(booking.start_hour, booking.hours);
      setMessage(
        el.message,
        "Booking confirmed! " + courtName + " on " + (booking.play_date || date) + " at " + timeRange + ". Total: " + safeFormatRupees(booking.amount) + ".",
        "success"
      );

      state.selectedStartHour = null;
      await loadSlots();
      clearQuoteDisplay();
      await loadMyBookings();
      if (state.currentUser && state.currentUser.role === "staff") {
        await loadAdminBookings();
      }
    } catch (_err) {
      setMessage(el.message, "Could not connect to the server. Please try again.", "error");
    } finally {
      el.bookBtn.disabled = false;
    }
  }

  // ---------------------------
  // My Bookings
  // ---------------------------
  function renderBookings(bookings) {
    if (!el.myBookings) return;
    el.myBookings.textContent = "";

    if (!state.currentUser) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "Log in to see your bookings.";
      el.myBookings.appendChild(p);
      return;
    }

    if (!Array.isArray(bookings) || bookings.length === 0) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = "You have no bookings yet. Pick a court and book your first slot!";
      el.myBookings.appendChild(p);
      return;
    }

    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap";

    const table = document.createElement("table");
    table.className = "data-table";

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    ["ID", "Court", "Sport", "Date", "Time", "Hours", "Amount", "Status", "Action"].forEach((label) => {
      const th = document.createElement("th");
      th.textContent = label;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    bookings.forEach((b) => {
      const tr = document.createElement("tr");

      const cells = [
        String(b.id),
        b.court_name || "-",
        b.sport || "-",
        b.play_date || "-",
        formatTimeRange(b.start_hour, b.hours),
        String(b.hours),
        safeFormatRupees(b.amount),
      ];

      cells.forEach((val) => {
        const td = document.createElement("td");
        td.textContent = val;
        tr.appendChild(td);
      });

      const statusTd = document.createElement("td");
      const statusBadge = document.createElement("span");
      statusBadge.className = "status-badge " + (b.status === "booked" ? "status-booked" : "status-cancelled");
      statusBadge.textContent = b.status === "booked" ? "Booked" : "Cancelled";
      statusTd.appendChild(statusBadge);
      tr.appendChild(statusTd);

      const actionTd = document.createElement("td");
      if (b.status === "booked") {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn btn-danger btn-small";
        cancelBtn.textContent = "Cancel";
        cancelBtn.addEventListener("click", () => cancelBooking(b.id));
        actionTd.appendChild(cancelBtn);
      } else {
        const dash = document.createElement("span");
        dash.className = "muted";
        dash.textContent = "—";
        actionTd.appendChild(dash);
      }
      tr.appendChild(actionTd);

      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    tableWrap.appendChild(table);
    el.myBookings.appendChild(tableWrap);
  }

  async function loadMyBookings() {
    if (!el.myBookings) return;

    if (!state.currentUser) {
      renderBookings([]);
      return;
    }

    el.myBookings.textContent = "";
    const loading = document.createElement("p");
    loading.className = "muted";
    loading.textContent = "Loading your bookings...";
    el.myBookings.appendChild(loading);

    try {
      const { response, data } = await apiFetch("/api/bookings");
      if (!response.ok) {
        el.myBookings.textContent = "";
        const p = document.createElement("p");
        p.className = "muted error-text";
        p.textContent = extractErrorMessage(data, "Could not load bookings.");
        el.myBookings.appendChild(p);
        return;
      }
      renderBookings(Array.isArray(data) ? data : []);
    } catch (_err) {
      el.myBookings.textContent = "";
      const p = document.createElement("p");
      p.className = "muted error-text";
      p.textContent = "Could not connect to the server. Please try again.";
      el.myBookings.appendChild(p);
    }
  }

  async function cancelBooking(bookingId) {
    if (!bookingId) return;
    const confirmed = window.confirm("Cancel this booking? This will free the slot for others.");
    if (!confirmed) return;

    clearMessage(el.message);
    try {
      const { response, data } = await apiFetch("/api/bookings/" + encodeURIComponent(bookingId) + "/cancel", {
        method: "POST",
      });
      if (!response.ok) {
        setMessage(el.message, extractErrorMessage(data, "Could not cancel booking."), "error");
        return;
      }
      setMessage(el.message, "Booking cancelled successfully.", "success");
      await loadMyBookings();
      await loadSlots();
      await updateQuote();
      if (state.currentUser && state.currentUser.role === "staff") {
        await loadAdminBookings();
      }
    } catch (_err) {
      setMessage(el.message, "Could not connect to the server. Please try again.", "error");
    }
  }

  // ---------------------------
  // Staff Dashboard
  // ---------------------------
  function renderAdminEmpty(message) {
    if (!el.adminBookingsBody) return;
    el.adminBookingsBody.textContent = "";
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 9;
    td.className = "table-empty";
    td.textContent = message || "No bookings found for this date.";
    tr.appendChild(td);
    el.adminBookingsBody.appendChild(tr);
  }

  function renderAdminBookings(bookings) {
    if (!el.adminBookingsBody) return;
    el.adminBookingsBody.textContent = "";

    if (!Array.isArray(bookings) || bookings.length === 0) {
      renderAdminEmpty("No bookings found for this date.");
      return;
    }

    bookings.forEach((b) => {
      const tr = document.createElement("tr");

      const values = [
        String(b.id),
        b.customer_name || "-",
        b.court_name || "-",
        b.play_date || "-",
        formatTimeRange(b.start_hour, b.hours),
        String(b.hours) + (Number(b.hours) === 1 ? " hr" : " hrs"),
        safeFormatRupees(b.amount),
      ];

      values.forEach((v) => {
        const td = document.createElement("td");
        td.textContent = v;
        tr.appendChild(td);
      });

      const statusTd = document.createElement("td");
      const badge = document.createElement("span");
      badge.className = "status-badge " + (b.status === "booked" ? "status-booked" : "status-cancelled");
      badge.textContent = b.status === "booked" ? "Booked" : "Cancelled";
      statusTd.appendChild(badge);
      tr.appendChild(statusTd);

      const actionTd = document.createElement("td");
      if (b.status === "booked") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-danger btn-small";
        btn.textContent = "Cancel";
        btn.addEventListener("click", () => adminCancelBooking(b.id));
        actionTd.appendChild(btn);
      } else {
        const span = document.createElement("span");
        span.className = "muted";
        span.textContent = "—";
        actionTd.appendChild(span);
      }
      tr.appendChild(actionTd);

      el.adminBookingsBody.appendChild(tr);
    });
  }

  async function loadAdminBookings() {
    if (!el.adminBookingsBody) return;
    if (!state.currentUser || state.currentUser.role !== "staff") {
      renderAdminEmpty("Staff access required.");
      return;
    }
    const date = el.adminDate ? el.adminDate.value : "";
    if (!date) {
      renderAdminEmpty("Select a date and load bookings.");
      return;
    }

    clearMessage(el.adminMessage);
    renderAdminEmpty("Loading...");
    try {
      const { response, data } = await apiFetch("/api/admin/bookings?date=" + encodeURIComponent(date));
      if (!response.ok) {
        renderAdminEmpty(extractErrorMessage(data, "Could not load bookings."));
        return;
      }
      renderAdminBookings(Array.isArray(data) ? data : []);
    } catch (_err) {
      renderAdminEmpty("Could not connect to the server. Please try again.");
    }
  }

  async function adminCancelBooking(bookingId) {
    if (!bookingId) return;
    const confirmed = window.confirm("Cancel booking #" + bookingId + "?");
    if (!confirmed) return;
    clearMessage(el.adminMessage);
    try {
      const { response, data } = await apiFetch("/api/bookings/" + encodeURIComponent(bookingId) + "/cancel", {
        method: "POST",
      });
      if (!response.ok) {
        setMessage(el.adminMessage, extractErrorMessage(data, "Could not cancel booking."), "error");
        return;
      }
      setMessage(el.adminMessage, "Booking #" + bookingId + " cancelled.", "success");
      await loadAdminBookings();
      await loadSlots();
      await loadMyBookings();
    } catch (_err) {
      setMessage(el.adminMessage, "Could not connect to the server. Please try again.", "error");
    }
  }

  // ---------------------------
  // UI wiring
  // ---------------------------
  function setupTabs() {
    if (!el.tabLogin || !el.tabRegister || !el.loginPanel || !el.registerPanel) return;

    function activateTab(tabName) {
      const isLogin = tabName === "login";
      const isRegister = tabName === "register";
      const isStaff = tabName === "staff";

      el.tabLogin.classList.toggle("active", isLogin);
      el.tabRegister.classList.toggle("active", isRegister);
      if (el.tabStaffLogin) el.tabStaffLogin.classList.toggle("active", isStaff);

      el.tabLogin.setAttribute("aria-selected", isLogin ? "true" : "false");
      el.tabRegister.setAttribute("aria-selected", isRegister ? "true" : "false");
      if (el.tabStaffLogin) el.tabStaffLogin.setAttribute("aria-selected", isStaff ? "true" : "false");

      el.loginPanel.style.display = isLogin ? "block" : "none";
      el.registerPanel.style.display = isRegister ? "block" : "none";
      if (el.staffLoginPanel) el.staffLoginPanel.style.display = isStaff ? "block" : "none";
    }

    el.tabLogin.addEventListener("click", () => activateTab("login"));
    el.tabRegister.addEventListener("click", () => activateTab("register"));
    if (el.tabStaffLogin) el.tabStaffLogin.addEventListener("click", () => activateTab("staff"));
  }

  function setupNav() {
    if (!el.navToggle || !el.mainNav) return;
    el.navToggle.addEventListener("click", () => {
      const isOpen = el.mainNav.classList.toggle("open");
      el.navToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
    el.mainNav.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        el.mainNav.classList.remove("open");
        el.navToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  function bindEvents() {
    if (el.courtSelect) {
      el.courtSelect.addEventListener("change", () => {
        state.selectedCourtId = Number(el.courtSelect.value) || null;
        state.selectedStartHour = null;
        loadSlots();
        updateQuote();
      });
    }

    if (el.dateInput) {
      el.dateInput.addEventListener("change", () => {
        state.selectedDate = el.dateInput.value;
        state.selectedStartHour = null;
        loadSlots();
        updateQuote();
      });
    }

    if (el.hoursSelect) {
      el.hoursSelect.addEventListener("change", () => {
        state.hours = Number(el.hoursSelect.value) || 1;
        updateQuote();
        updateSelectedSlotDisplay();
      });
    }

    if (el.sportFilter) {
      el.sportFilter.addEventListener("change", () => {
        renderCourts();
      });
    }

    if (el.bookBtn) {
      el.bookBtn.addEventListener("click", handleBook);
    }

    if (el.logoutBtn) {
      el.logoutBtn.addEventListener("click", handleLogout);
    }

    if (el.loginForm) {
      el.loginForm.addEventListener("submit", handleLogin);
    }

    if (el.staffLoginForm) {
      el.staffLoginForm.addEventListener("submit", handleStaffLogin);
    }

    if (el.registerForm) {
      el.registerForm.addEventListener("submit", handleRegister);
    }

    if (el.refreshBookingsBtn) {
      el.refreshBookingsBtn.addEventListener("click", () => {
        loadMyBookings();
      });
    }

    if (el.adminLoadBtn) {
      el.adminLoadBtn.addEventListener("click", () => {
        loadAdminBookings();
      });
    }

    if (el.adminDate) {
      el.adminDate.addEventListener("change", () => {
        loadAdminBookings();
      });
    }
  }

  async function init() {
    setupNav();
    setupTabs();
    bindEvents();

    // Set date using todayISO()
    const today = safeTodayISO();
    state.selectedDate = today;
    if (el.dateInput) {
      el.dateInput.value = today;
      el.dateInput.min = today;
    }
    if (el.adminDate) {
      el.adminDate.value = today;
    }

    if (el.hoursSelect) {
      state.hours = Number(el.hoursSelect.value) || 1;
    }

    // Load courts
    await loadCourts();

    // Load slots
    await loadSlots();

    // Check auth
    await loadCurrentUser();

    // Display correct interface
    await loadMyBookings();

    if (state.currentUser && state.currentUser.role === "staff") {
      await loadAdminBookings();
    } else {
      renderAdminEmpty("Staff access required.");
    }

    clearQuoteDisplay();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
