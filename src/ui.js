// Tabs, URL hashes, the two containers (full page panel and profile box) and all click actions.
CFU.view = null;
CFU.dirty = false;
CFU.draft = null;        // rating/tag filter being edited
CFU.topicChoice = null;  // topic picked in the By Topic menu
CFU.views = {};     // name -> (data, analysis) => { title, html }
CFU.actions = {};   // data-act -> handler(element)

// view -> [url hash, where it is shown]
CFU.ROUTES = {
  upsolve: ["cfu-upsolve", "page"], skipped: ["cfu-skipped", "page"], virtual: ["cfu-virtual", "page"],
  gyms: ["cfu-gyms", "page"], levelup: ["cfu-levelup", "page"], leveltopic: ["cfu-levelup-topic", "page"],
  settings: ["cfu-settings", "page"],
  upsolved: ["cfu-upsolved", "profile"], review: ["cfu-review", "profile"], stats: ["cfu-stats", "profile"],
  ratings: ["cfu-topic-ratings", "profile"]
};
CFU.HEADER_TABS = [["upsolve", "To Upsolve"], ["gyms", "My Gyms"], ["levelup", "Level Up"]];
CFU.PROFILE_TABS = [["upsolved", "Upsolved"], ["review", "Need Review (AI / Editorial)"], ["stats", "Weak Points"], ["ratings", "Topic Ratings"]];

CFU.table = (heads, rows, empty) => `
  <table class="cf-ext-table">
    <thead><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.join("") || `<tr><td colspan="${heads.length}">${empty}</td></tr>`}</tbody>
  </table>`;

CFU.button = (act, label, key, extra = "") =>
  `<button type="button" class="cf-ext-btn" data-act="${act}"${key ? ` data-key="${CFU.esc(key)}"` : ""} ${extra}>${label}</button>`;

CFU.onOwnProfile = () => {
  const handle = CFU.getHandle();
  return Boolean(handle && location.pathname.startsWith("/profile/") &&
    CFU.handleFromHref(location.pathname).toLowerCase() === handle.toLowerCase());
};

// Real links, so "open in new tab" and middle click work.
CFU.href = view => {
  const [hash, where] = CFU.ROUTES[view];
  const path = where === "profile" ? `/profile/${encodeURIComponent(CFU.getHandle() || "")}` : "/";
  return `${path}#${hash}`;
};
CFU.link = (view, label, cls = "") => `<a href="${CFU.href(view)}" data-view="${view}" class="${cls}">${label}</a>`;

CFU.container = where => {
  const id = where === "profile" ? "cf-ext-profile" : "cf-ext-main-panel";
  let box = document.getElementById(id);
  if (box) return box;
  const page = document.getElementById("pageContent");
  if (!page) return null;
  box = document.createElement("div");
  box.id = id;
  box.className = `roundbox cf-ext-root cf-ext-panel${where === "page" ? " cf-ext-hidden" : ""}`;
  if (where === "page") page.prepend(box);
  else {
    const info = page.querySelector(".userbox")?.closest(".roundbox") || page.querySelector(".roundbox:not(.cf-ext-root)");
    if (info) info.after(box); else page.prepend(box);
  }
  box.addEventListener("toggle", e => {
    if (!e.target.dataset?.open) return;
    if (e.target.open) CFU.opened.add(e.target.dataset.open); else CFU.opened.delete(e.target.dataset.open);
  }, true);
  box.addEventListener("input", e => { if (e.target.closest("[data-editor]")) CFU.dirty = true; });
  return box;
};
CFU.opened = new Set(); // <details> that stay open across re-renders

CFU.statusText = data => CFU.syncing ? "Syncing..."
  : !CFU.getHandle() ? "Log in to sync"
  : CFU.lastError ? `Sync failed: ${CFU.esc(CFU.lastError)}`
  : `Updated ${CFU.ago(data.state?.syncedAt)}`;

CFU.render = async () => {
  if (!CFU.view && !CFU.onOwnProfile()) return;
  const data = await CFU.load();
  // Read the view after loading: the user may have switched tabs meanwhile.
  const where = CFU.view ? CFU.ROUTES[CFU.view][1] : "profile";
  const box = CFU.container(where);
  if (!box) return;
  // Do not wipe something the user is typing.
  if (CFU.dirty || box.querySelector("textarea:focus, input[type=text]:focus")) return;
  const content = CFU.view ? CFU.views[CFU.view](data, CFU.analyze(data)) : null;
  const tools = `<small>${CFU.statusText(data)}</small>`;

  if (where === "profile") {
    box.innerHTML = `
      <div class="cf-ext-header-row">
        <div class="cf-ext-tabs">${CFU.PROFILE_TABS.map(([v, l]) => CFU.link(v, l, v === CFU.view ? "cf-ext-active" : "")).join("")}</div>
        <div class="cf-ext-actions">${tools} ${CFU.view ? CFU.button("close", "Close") : ""}</div>
      </div>${content ? content.html : ""}`;
  } else {
    box.innerHTML = `
      <div class="cf-ext-header-row">
        <strong>${content.title}</strong>
        <div class="cf-ext-actions">${tools} ${CFU.button("close", "Close")}</div>
      </div>${content.html}`;
  }
};

CFU.hidePage = panel => [...panel.parentElement.children]
  .forEach(el => el.classList.toggle("cf-ext-page-hidden", el !== panel));

CFU.showPage = () => {
  document.getElementById("cf-ext-main-panel")?.classList.add("cf-ext-hidden");
  document.querySelectorAll(".cf-ext-page-hidden").forEach(el => el.classList.remove("cf-ext-page-hidden"));
};

CFU.open = async view => {
  const where = CFU.ROUTES[view][1];
  if (where === "profile" && !CFU.onOwnProfile()) {
    if (CFU.getHandle()) location.href = CFU.href(view);
    return;
  }
  CFU.view = view;
  CFU.dirty = false;
  CFU.draft = null;
  CFU.showPage();
  const box = CFU.container(where);
  if (!box) return;
  if (where === "page") {
    CFU.hidePage(box);
    box.classList.remove("cf-ext-hidden");
  }
  await CFU.render();
};

CFU.close = async () => {
  CFU.view = null;
  CFU.dirty = false;
  CFU.showPage();
  history.replaceState(null, "", location.pathname + location.search);
  await CFU.render();
};

CFU.route = () => {
  const view = Object.keys(CFU.ROUTES).find(v => `#${CFU.ROUTES[v][0]}` === location.hash);
  if (view) return CFU.open(view);
  if (CFU.view) { CFU.view = null; CFU.showPage(); }
  return CFU.render();
};

CFU.injectMenu = () => {
  const menu = document.querySelector(".main-menu-list");
  if (!menu || menu.querySelector(".cf-ext-nav-btn")) return;
  for (const [view, label] of CFU.HEADER_TABS) {
    const li = document.createElement("li");
    li.innerHTML = CFU.link(view, label, "cf-ext-nav-btn");
    menu.appendChild(li);
  }
};

document.addEventListener("click", e => {
  const link = e.target.closest?.("a[data-view]");
  // Modified and middle clicks keep the normal browser behaviour.
  if (link && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    const [hash, where] = CFU.ROUTES[link.dataset.view];
    if (where === "profile" && !CFU.onOwnProfile()) return;
    e.preventDefault();
    history.pushState(null, "", `#${hash}`);
    CFU.open(link.dataset.view).catch(console.error);
    return;
  }
  const btn = e.target.closest?.(".cf-ext-root [data-act]");
  if (btn && CFU.actions[btn.dataset.act]) Promise.resolve(CFU.actions[btn.dataset.act](btn)).catch(console.error);
});

document.addEventListener("change", e => {
  const el = e.target;
  if (!el.closest?.(".cf-ext-root")) return;
  if (el.id === "cf-ext-topic") CFU.topicChoice = el.value;
  if (el.matches('#cf-ext-main-panel input[name=tag], #cf-ext-all-mode')) CFU.draft = CFU.readFilter(el.closest(".cf-ext-panel"));
  if (el.dataset.via && el.value) {
    el.blur();
    CFU.saveVia(el.dataset.via, el.value).then(CFU.changed).catch(console.error);
  }
  if (el.dataset.vpref) CFU.update(CFU.KEYS.VPREFS, p => { p[el.dataset.vpref] = el.value; });
});

// Number fields are plain text so the browser locale cannot switch them to Arabic-Indic digits.
document.addEventListener("input", e => {
  const el = e.target;
  if (!el.matches?.(".cf-ext-root .cf-ext-num")) return;
  el.value = el.value.replace(/[٠-٩۰-۹]/g, d => d.charCodeAt(0) & 15).replace(/\D/g, "");
  if (el.id === "cf-ext-min" || el.id === "cf-ext-max") CFU.draft = CFU.readFilter(el.closest(".cf-ext-panel"));
});

window.addEventListener("hashchange", () => CFU.route());
window.addEventListener("popstate", () => CFU.route());

Object.assign(CFU.actions, {
  close: () => CFU.close(),
  note: el => CFU.openNote(el.dataset.key, el.dataset.title),
  hint: async el => { await CFU.update(CFU.KEYS.HINTS, h => { h[el.dataset.key] = (h[el.dataset.key] || 0) + 1; }); CFU.changed(); },
  later: async el => { await CFU.dismissPrompt(el.dataset.key); CFU.changed(); },
  toggleManual: async el => {
    const { key, title } = el.dataset;
    await CFU.update(CFU.KEYS.MANUAL, manual => {
      if (manual[key]) delete manual[key];
      else manual[key] = { ...CFU.parseKey(key), name: title, addedAt: Date.now() };
    });
    CFU.changed();
  }
});

CFU.clock = ms => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  return `${h ? `${h}:` : ""}${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

// Live countdown (virtual) and stopwatches (Level Up).
setInterval(() => {
  document.querySelectorAll("[data-end]").forEach(el => {
    const left = Number(el.dataset.end) - Date.now();
    el.textContent = left > 0 ? CFU.clock(left) : "Time is up";
  });
  document.querySelectorAll("[data-since]").forEach(el => {
    el.textContent = CFU.clock(Number(el.dataset.elapsed) + Date.now() - Number(el.dataset.since));
  });
}, 1000);
