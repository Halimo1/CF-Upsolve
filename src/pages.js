// Additions to the problem page and the submissions tables.
CFU.currentProblem = () => {
  const m = location.pathname.match(/^\/(?:contest|gym)\/(\d+)\/problem\/([A-Za-z0-9]+)/) ||
    location.pathname.match(/^\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)/);
  return m ? { contestId: Number(m[1]), index: m[2].toUpperCase() } : null;
};

CFU.renderProblemButtons = async () => {
  const prob = CFU.currentProblem();
  const title = document.querySelector(".problem-statement .title");
  if (!prob || !title) return;

  const key = CFU.key(prob.contestId, prob.index);
  const data = await CFU.load();
  const a = CFU.analyze(data);
  const name = title.textContent.replace(/^[A-Za-z0-9]+\.\s*/, "").trim();

  let wrap = document.querySelector(".cf-ext-problem-btn-wrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "cf-ext-root cf-ext-problem-btn-wrap cf-ext-actions";
    title.after(wrap);
  }
  // Do not rebuild a menu the user has open.
  if (wrap.querySelector("select:focus")) return;
  // Tags are revealed one at a time, in order. The rating is never shown.
  const tags = a.info(key).tags.filter(t => t !== "*special");
  const shown = Math.min(data.hints[key] || 0, tags.length);
  const hints = a.solved[key] ? "" : `
    ${tags.slice(0, shown).map(t => `<span class="cf-ext-chip">${CFU.esc(t)}</span>`).join("")}
    ${!tags.length ? "<small>No tags yet</small>"
      : shown < tags.length ? CFU.button("hint", `💡 Hint (${shown}/${tags.length})`, key) : "<small>No more hints</small>"}`;
  const main = a.solved[key] ? `<span>✅ Solved</span> ${CFU.viaSelect(data, key)}`
    : `<button type="button" class="cf-ext-btn" data-act="toggleManual" data-key="${CFU.esc(key)}" data-title="${CFU.esc(name)}">
        ${data.manual[key] ? "Added to Upsolve List ✓ (Remove)" : "Add to Upsolve List"}</button>`;
  wrap.innerHTML = `${main} ${CFU.noteButton(data.notes, { key, name })} ${hints}`;
};

CFU.isMine = row => {
  const handle = CFU.getHandle();
  const author = row.querySelector("td.status-party-cell a[href^='/profile/']");
  return Boolean(handle && author &&
    CFU.handleFromHref(author.getAttribute("href")).toLowerCase() === handle.toLowerCase());
};

CFU.submissionRows = () => [...document.querySelectorAll("table.status-frame-datatable tr[data-submission-id]")]
  .map(row => {
    const link = row.querySelector("td[data-problemid] a");
    const m = (link?.getAttribute("href") || "")
      .match(/\/(?:contest|problemset\/problem|gym)\/(\d+)\/(?:problem\/)?([A-Za-z0-9]+)/);
    return m && { row, link, key: CFU.key(Number(m[1]), m[2]) };
  }).filter(Boolean);

// Rating badges appear only on problems you have already solved.
CFU.renderBadges = async () => {
  const rows = CFU.submissionRows();
  if (!rows.length) return;
  const a = CFU.analyze(await CFU.load());
  for (const { link, key } of rows) {
    const { rating } = a.info(key);
    if (!a.solved[key] || !rating || link.parentElement.querySelector(".cf-ext-rating-badge")) continue;
    const badge = document.createElement("span");
    badge.className = "cf-ext-rating-badge";
    badge.textContent = `*${rating}`;
    badge.style.color = CFU.ratingColor(rating);
    link.parentElement.appendChild(badge);
  }
};

// A new submission or verdict of yours on screen triggers a sync (other users' rows are ignored).
CFU.watchSubmissions = () => {
  const table = document.querySelector("table.status-frame-datatable");
  if (!table) return;
  const seen = new Set();
  let timer;
  const check = async () => {
    const data = await CFU.load();
    let found = false;
    for (const { row } of CFU.submissionRows()) {
      if (!CFU.isMine(row)) continue;
      const id = row.getAttribute("data-submission-id");
      const verdict = row.querySelector("[submissionverdict]")?.getAttribute("submissionverdict") || "";
      const stored = data.state?.subs[id]?.[3];
      const changed = stored === undefined || (verdict && verdict !== "TESTING" && stored !== verdict);
      if (changed && !seen.has(`${id}:${verdict}`)) {
        seen.add(`${id}:${verdict}`);
        found = true;
      }
    }
    if (found) await CFU.sync({ force: true });
  };
  // Ignore the changes made by the extension itself.
  const ours = n => n.nodeType === 1 && n.closest(".cf-ext-root, .cf-ext-rating-badge");
  new MutationObserver(records => {
    if (records.every(r => ours(r.target) || (r.addedNodes.length && [...r.addedNodes].every(ours)))) return;
    clearTimeout(timer);
    timer = setTimeout(check, 1500);
  }).observe(table, { subtree: true, childList: true, attributes: true, attributeFilter: ["submissionverdict"] });
  check();
};
