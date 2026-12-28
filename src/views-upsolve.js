// To Upsolve, Skipped, Virtual Upsolve and My Gyms.
CFU.views.upsolve = (data, a) => {
  const f = CFU.draft || data.filter;
  const all = CFU.pending(data, a);
  const show = all.filter(i => CFU.passesFilter(i, f));
  const allTags = [...new Set([...all.flatMap(i => i.tags), ...f.tags])].sort();
  // Rating and tags are used for filtering only and never printed here.
  const rows = list => list.map(i => `
    <tr><td>${CFU.problemLink(i)}</td><td>${CFU.formatDate(i.date)}</td>
    <td class="cf-ext-actions">${i.source === "manual" ? CFU.button("remove", "Remove", i.key) : CFU.button("skip", "Skip", i.key)}</td></tr>`);
  const manual = show.filter(i => i.source === "manual");
  const auto = show.filter(i => i.source === "contest");

  return {
    title: "To Upsolve",
    html: `
      <div class="cf-ext-controls">
        ${CFU.link("virtual", data.virtual ? "⏱ Virtual Upsolve (running)" : "⏱ Virtual Upsolve", "cf-ext-btn cf-ext-primary")}
        ${CFU.button("random", "🎲 Random")}
        ${CFU.link("skipped", `Skipped (${Object.keys(data.skipped).length})`, "cf-ext-btn")}
      </div>
      <div class="cf-ext-controls">
        <label>Min Rating <input type="text" inputmode="numeric" lang="en" dir="ltr" class="cf-ext-input cf-ext-num" id="cf-ext-min" value="${CFU.esc(f.min)}"></label>
        <label>Max Rating <input type="text" inputmode="numeric" lang="en" dir="ltr" class="cf-ext-input cf-ext-num" id="cf-ext-max" value="${CFU.esc(f.max)}"></label>
        <details class="cf-ext-tags" data-open="tags"${CFU.opened.has("tags") ? " open" : ""}>
          <summary>Tags (${f.tags.length || "all"})</summary>
          <div class="cf-ext-tag-list">
            <label><input type="checkbox" id="cf-ext-all-mode" ${f.mode === "all" ? "checked" : ""}> <b>Must have all selected</b></label>
            ${allTags.map(t => `<label><input type="checkbox" name="tag" value="${CFU.esc(t)}" ${f.tags.includes(t) ? "checked" : ""}> ${CFU.esc(t)}</label>`).join("")}
          </div>
        </details>
        ${CFU.button("filter", "Filter")} ${CFU.button("clear", "Clear")}
      </div>
      <div class="cf-ext-section-title">Manual List (${manual.length})</div>
      ${CFU.table(["Problem", "Added", "Actions"], rows(manual), "No problems match.")}
      <div class="cf-ext-section-title">Contest Queue (${auto.length})</div>
      ${CFU.table(["Problem", "Contest date", "Actions"], rows(auto), "No problems match.")}`
  };
};

CFU.views.skipped = (data, a) => {
  // Entries skipped by version 1 are stored as `true` and have no date.
  const rows = Object.entries(data.skipped)
    .sort((x, y) => Number(y[1]) - Number(x[1]))
    .map(([key, at]) => `<tr><td>${CFU.problemLink(a.info(key))}</td><td>${at > 1 ? CFU.formatDate(at) : "-"}</td>
      <td>${CFU.button("restore", "Restore", key)}</td></tr>`);
  return {
    title: `Skipped (${rows.length})`,
    html: `<div class="cf-ext-controls">${CFU.link("upsolve", "← To Upsolve", "cf-ext-btn")}</div>
      ${CFU.table(["Problem", "Skipped on", "Action"], rows, "Nothing skipped.")}`
  };
};

CFU.readFilter = panel => ({
  min: panel.querySelector("#cf-ext-min").value,
  max: panel.querySelector("#cf-ext-max").value,
  tags: [...panel.querySelectorAll("input[name=tag]:checked")].map(c => c.value),
  mode: panel.querySelector("#cf-ext-all-mode").checked ? "all" : "any"
});

CFU.virtualPool = (data, a) => CFU.pending(data, a)
  .filter(i => CFU.passesFilter(i, { min: data.vprefs.min, max: data.vprefs.max, tags: [] }));

CFU.views.virtual = (data, a) => {
  const v = data.virtual;
  const p = data.vprefs;
  const back = CFU.link("upsolve", "← To Upsolve", "cf-ext-btn");
  const input = (name, label, attrs) =>
    `<label>${label} <input type="text" inputmode="numeric" lang="en" dir="ltr" class="cf-ext-input cf-ext-num" data-vpref="${name}" value="${CFU.esc(p[name])}" ${attrs}></label>`;
  if (!v) {
    return {
      title: "Virtual Upsolve",
      html: `<div class="cf-ext-controls">${back}</div>
        <div class="cf-ext-controls">
          ${input("count", "Problems", "")}
          ${input("minutes", "Minutes", "")}
          ${input("min", "Min difficulty", 'placeholder="any"')}
          ${input("max", "Max difficulty", 'placeholder="any"')}
          ${CFU.button("vStart", "▶ Start")}
        </div>`
    };
  }
  const end = v.start + v.minutes * 60000;
  let done = 0;
  const rows = v.keys.map((key, n) => {
    const at = a.perProblem[key]?.lastAcAt;
    const ok = at >= v.start && at <= end;
    if (ok) done++;
    return `<tr><td>${String.fromCharCode(65 + n)}. ${CFU.problemLink(a.info(key))}</td>
      <td>${ok ? `✅ at ${CFU.clock(at - v.start)}` : "—"}</td></tr>`;
  });
  return {
    title: "Virtual Upsolve",
    html: `<div class="cf-ext-controls">${back}
        <b class="cf-ext-timer" data-end="${end}">${Date.now() < end ? CFU.clock(end - Date.now()) : "Time is up"}</b>
        <span>Solved ${done}/${v.keys.length}</span> ${CFU.button("vEnd", "End virtual")}</div>
      ${CFU.table(["Problem", "Status"], rows, "")}`
  };
};

CFU.views.gyms = (data, a) => {
  const rows = Object.entries(a.gyms).sort((x, y) => y[1] - x[1]).map(([id, last]) => `
    <tr><td><a href="https://codeforces.com/gym/${Number(id)}" target="_blank" rel="noopener">${CFU.esc(data.gymInfo[id]?.name || `Gym ${id}`)}</a></td>
    <td>${CFU.formatDate(last * 1000)}</td></tr>`);
  return { title: `My Gyms (${rows.length})`, html: CFU.table(["Gym Name", "Last virtual"], rows, "No gyms found.") };
};

CFU.openRandom = list => {
  const pick = CFU.pickRandom(list);
  if (pick) window.open(CFU.problemUrl(pick.contestId, pick.index), "_blank", "noopener");
  else alert("No matching problems.");
};

Object.assign(CFU.actions, {
  filter: async el => {
    await CFU.save(CFU.KEYS.FILTER, CFU.readFilter(el.closest(".cf-ext-panel")));
    CFU.draft = null;
    CFU.opened.delete("tags");
    el.blur();
    await CFU.render();
  },
  clear: async () => {
    CFU.draft = null;
    await CFU.save(CFU.KEYS.FILTER, { min: "", max: "", tags: [], mode: "any" });
    await CFU.render();
  },
  random: async () => {
    const data = await CFU.load();
    CFU.openRandom(CFU.pending(data, CFU.analyze(data)).filter(i => CFU.passesFilter(i, data.filter)));
  },
  skip: async el => { await CFU.update(CFU.KEYS.SKIPPED, s => { s[el.dataset.key] = Date.now(); }); CFU.changed(); },
  restore: async el => { await CFU.update(CFU.KEYS.SKIPPED, s => { delete s[el.dataset.key]; }); CFU.changed(); },
  remove: async el => { await CFU.update(CFU.KEYS.MANUAL, m => { delete m[el.dataset.key]; }); CFU.changed(); },
  vStart: async () => {
    const data = await CFU.load();
    const count = Math.round(Number(data.vprefs.count));
    const minutes = Number(data.vprefs.minutes);
    if (!(count >= 1 && count <= 10 && minutes >= 1)) return alert("Choose 1-10 problems and a positive duration.");
    const pool = CFU.virtualPool(data, CFU.analyze(data));
    if (pool.length < count) return alert(`Only ${pool.length} problems in your list match.`);
    const picks = [];
    while (picks.length < count) picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    picks.sort((x, y) => (x.rating || 0) - (y.rating || 0));
    await CFU.save(CFU.KEYS.VIRTUAL, { start: Date.now(), minutes, keys: picks.map(i => i.key) });
    CFU.changed();
  },
  vEnd: async () => { await chrome.storage.local.remove(CFU.KEYS.VIRTUAL); CFU.changed(); }
});
