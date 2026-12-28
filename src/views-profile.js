// The four tabs under your profile.
CFU.views.upsolved = (data, a) => {
  const items = Object.entries(data.upsolved)
    .map(([key, item]) => ({ ...item, key, solvedAt: a.solved[key] || item.solvedAt }))
    .sort((x, y) => (y.solvedAt || 0) - (x.solvedAt || 0));
  const rows = items.map(i => `
    <tr><td>${CFU.problemLink(i)}</td>
    <td style="color:${CFU.ratingColor(i.rating)}"><b>${i.rating || "-"}</b></td>
    <td>${CFU.esc((i.tags || []).join(", ") || "-")}</td>
    <td>${CFU.formatDate(i.solvedAt)}</td></tr>`);
  return { title: "Upsolved", html: CFU.table(["Problem", "Rating", "Tags", "Solved"], rows, "No upsolved problems yet.") };
};

CFU.views.review = (data, a) => {
  const rows = Object.entries(data.reviews)
    .filter(([, r]) => r.redo)
    .sort((x, y) => y[1].markedAt - x[1].markedAt)
    .map(([key, r]) => `<tr><td>${CFU.problemLink(a.info(key))}</td><td>${CFU.formatDate(r.markedAt)}</td>
      <td>${CFU.button("reviewSkip", "Skip forever", key)}</td></tr>`);
  return {
    title: "Need Review",
    html: `<p>Solve these again, then set them to <b>Alone</b> on the problem page to clear them.</p>
      ${CFU.table(["Problem", "Added", "Actions"], rows, "Nothing to review 👏")}`
  };
};

CFU.views.stats = (data, a) => {
  const stats = CFU.topicStats(data, a);
  const percent = s => `<span class="cf-ext-bar"><i style="width:${Math.round(s * 100)}%"></i></span> ${Math.round(s * 100)}%`;
  return {
    title: "Weak Points",
    html: `<p>From all your submissions; higher means more trouble. <b>Stuck</b>: tried, not solved. <b>Hard</b>: solved with difficulty.</p>
      ${stats.map(t => `
        <details data-open="topic-${CFU.esc(t.id)}"${CFU.opened.has(`topic-${t.id}`) ? " open" : ""} class="cf-ext-topic">
          <summary><b>${CFU.esc(t.name)}</b> ${percent(t.score)} <small>tried ${t.tried} · stuck ${t.stuck} · hard ${t.hard}</small></summary>
          ${t.pool.length ? CFU.button("drill", `🎲 Train (${t.pool.length})`, t.id) : ""}
          ${CFU.table(["Sub-tag", "Weakness", "Tried", "Stuck", "Hard", "Avg wrong"], t.tags.map(s => `
            <tr><td>${CFU.esc(s.tag)}</td><td>${percent(s.score)}</td><td>${s.tried}</td><td>${s.stuck}</td><td>${s.hard}</td>
            <td>${s.avgFails.toFixed(1)}</td></tr>`), "")}
        </details>`).join("") || "No data yet."}`
  };
};

CFU.views.ratings = data => {
  const ratings = CFU.topicRatings(data.levelLog);
  const rows = CFU.topicConfig(data).topics.map(t => {
    const r = ratings[t.id];
    return `<tr><td>${CFU.esc(t.name)}</td><td><b>${r?.rating || 0}</b></td><td>${r?.count || 0}</td>
      <td>${r?.timed ? CFU.clock((r.seconds / r.timed) * 1000) : "-"}</td></tr>`;
  });
  return {
    title: "Topic Ratings",
    html: `<p>Internal Level Up ratings only. They are unrelated to your Codeforces rating.</p>
      ${CFU.table(["Topic", "Rating", "Solved", "Avg time"], rows, "")}`
  };
};

Object.assign(CFU.actions, {
  reviewSkip: async el => {
    if (!confirm("Remove this problem from Need Review forever?")) return;
    await CFU.update(CFU.KEYS.REVIEWS, r => { r[el.dataset.key].redo = false; r[el.dataset.key].redoSkipped = true; });
    CFU.changed();
  },
  drill: async el => {
    const data = await CFU.load();
    CFU.openRandom(CFU.topicStats(data, CFU.analyze(data)).find(t => t.id === el.dataset.key)?.pool || []);
  }
});
