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
    title: "Review",
    html: `<p>Solve these again, then set them to <b>Alone</b> on the problem page to clear them.</p>
      ${CFU.table(["Problem", "Added", "Actions"], rows, "Nothing to review 👏")}`
  };
};

CFU.views.stats = (data, a) => {
  const percent = v => `<span class="cf-ext-bar"><i style="width:${Math.round(v * 100)}%"></i></span> ${Math.round(v * 100)}%`;
  const rows = CFU.topicStats(data, a).map(t => `
    <tr><td>${CFU.esc(t.name)}</td><td>${t.solved}</td><td>${t.subs}</td>
    <td>${t.subs ? percent(t.accepted) : "-"}</td><td>${t.subs ? percent(t.wrong) : "-"}</td>
    <td>${CFU.button("train", "🎲 Train", t.id)}</td></tr>`);
  return {
    title: "Weak Points",
    html: CFU.table(["Topic", "Solved", "Submissions", "Accepted", "Wrong", "Practice"], rows, "No data yet.")
  };
};

CFU.views.ratings = (data, a) => {
  const ratings = CFU.topicRatings(data, a);
  const rows = CFU.topicConfig(data).topics.map(t => {
    const r = ratings[t.id];
    return `<tr><td>${CFU.esc(t.name)}</td><td><b>${r?.rating || 0}</b></td><td>${r?.count || 0}</td>
      <td>${r?.timed ? CFU.clock((r.seconds / r.timed) * 1000) : "-"}</td></tr>`;
  });
  return {
    title: "Ratings",
    html: `<p>Internal Level Up ratings only. They are unrelated to your Codeforces rating.</p>
      ${CFU.table(["Topic", "Rating", "Solved", "Avg time"], rows, "")}`
  };
};

Object.assign(CFU.actions, {
  reviewSkip: async el => {
    if (!confirm("Remove this problem from Review forever?")) return;
    await CFU.update(CFU.KEYS.REVIEWS, r => { r[el.dataset.key].redo = false; r[el.dataset.key].redoSkipped = true; });
    CFU.changed();
  },
  train: async el => {
    const data = await CFU.load();
    CFU.openRandom(CFU.trainPool(data, CFU.analyze(data), el.dataset.key));
  }
});
