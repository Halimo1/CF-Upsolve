// Level Up: its own ratings, built only from problems solved inside it.
CFU.SET_SIZE = 5;
CFU.DISCOUNT_BEFORE_CONTEST = 1775;
CFU.CORRECTION_MS = 24 * 3600 * 1000;

CFU.effective = (contestId, rating) =>
  contestId < CFU.DISCOUNT_BEFORE_CONTEST ? Math.round(rating * 0.8) : rating;

// Replays the finished problems, so a corrected choice recalculates cleanly.
//  Alone: move 25% of the way towards (difficulty + 150), scaled by speed, never below 0 gain.
//  Hint: -40. AI or tutorial: -100. Each wrong attempt: -15 (at most -60).
CFU.topicRatings = log => {
  const out = {};
  for (const r of [...log].sort((x, y) => x.solvedAt - y.solvedAt)) {
    const t = out[r.topic] || (out[r.topic] = { rating: 0, count: 0, pace: [], seconds: 0, timed: 0, via: {} });
    const difficultyScale = 2 ** Math.max(-2, Math.min(2, (r.difficulty - Math.max(t.rating, 800)) / 400));
    // pace = solve time corrected for how hard the problem was compared with your level then.
    const pace = r.seconds > 0 ? r.seconds / difficultyScale : null;
    const usual = t.pace.length ? t.pace.reduce((s, v) => s + v, 0) / t.pace.length : 20 * 60;
    const speed = pace ? Math.max(0.5, Math.min(1.5, 1 - 0.35 * Math.log2(pace / usual))) : 1;
    const penalty = Math.min(60, 15 * r.wrong);
    let delta;
    if (r.via === "alone") delta = Math.max(0, 0.25 * Math.max(0, r.difficulty + 150 - t.rating) * speed - penalty);
    else delta = -(r.via === "hint" ? 40 : 100) - penalty;
    r.delta = Math.round(Math.max(0, t.rating + delta)) - t.rating;
    t.rating += r.delta;
    t.count++;
    t.via[r.via] = (t.via[r.via] || 0) + 1;
    if (pace) {
      t.seconds += r.seconds;
      t.timed++;
      if (r.via === "alone") t.pace = [...t.pace, pace].slice(-20);
    }
  }
  return out;
};

// Unsolved (never OK), rated, one-topic problems without excluded tags.
CFU.levelCandidates = (data, a, taken) => {
  const config = CFU.topicConfig(data);
  const byTopic = {};
  for (const key of Object.keys(a.problems)) {
    if (a.solved[key] || taken.has(key)) continue;
    const info = a.info(key);
    if (!info.rating || info.tags.includes("*special") || info.tags.some(t => config.excluded.includes(t))) continue;
    const topic = CFU.topicOf(config, info.tags);
    if (topic) (byTopic[topic.id] || (byTopic[topic.id] = [])).push({ key, difficulty: CFU.effective(info.contestId, info.rating) });
  }
  return byTopic;
};

// Rating 0 starts from the easiest ones; otherwise problems just above the topic rating.
CFU.pickForRating = (pool, rating) => {
  const sorted = [...pool].sort((x, y) => x.difficulty - y.difficulty);
  if (!sorted.length) return null;
  const low = Math.max(rating, sorted[0].difficulty);
  let near = rating ? sorted.filter(p => p.difficulty >= low && p.difficulty <= low + 150) : [];
  if (!near.length) {
    const base = (sorted.find(p => p.difficulty >= rating) || sorted[sorted.length - 1]).difficulty;
    near = sorted.filter(p => Math.abs(p.difficulty - base) <= 50);
  }
  return CFU.pickRandom(near);
};

// topicId null = Random mode (topics may repeat). Returns null when nothing fits.
CFU.buildSet = (data, a, topicId) => {
  const ratings = CFU.topicRatings(data.levelLog);
  const taken = new Set([data.levelup.random, data.levelup.topic].flatMap(s => s?.items.map(i => i.key) || []));
  const byTopic = CFU.levelCandidates(data, a, taken);
  const items = [];
  while (items.length < CFU.SET_SIZE) {
    const id = topicId || CFU.pickRandom(Object.keys(byTopic).filter(k => byTopic[k].length));
    const pick = id && CFU.pickForRating(byTopic[id] || [], ratings[id]?.rating || 0);
    if (!pick) break;
    byTopic[id] = byTopic[id].filter(p => p.key !== pick.key);
    items.push({ ...pick, topic: id, assignedAt: Date.now(), elapsed: 0, since: null, solvedAt: null, wrong: 0, done: false });
  }
  return items.length === CFU.SET_SIZE ? { topicId, items } : null;
};

CFU.startLevel = (mode, topicId) => navigator.locks.request("cfu-level", async () => {
  const data = await CFU.load();
  if (!data.state || !data.problemset) return alert("Still syncing, try again in a moment.");
  if (data.levelup[mode]) return;
  const session = CFU.buildSet(data, CFU.analyze(data), topicId);
  if (!session) return alert("Not enough unsolved problems for this topic.");
  await CFU.save(CFU.KEYS.LEVELUP, { ...data.levelup, [mode]: session });
});

CFU.timerAction = (mode, key, action) => navigator.locks.request("cfu-level", async () => {
  const data = await CFU.load();
  const item = data.levelup[mode]?.items.find(i => i.key === key);
  if (!item || item.solvedAt) return;
  const now = Date.now();
  if (action === "start" && !item.since) item.since = now;
  if (action === "pause" && item.since) { item.elapsed += now - item.since; item.since = null; }
  if (action === "reset") { item.elapsed = 0; item.since = null; }
  await CFU.save(CFU.KEYS.LEVELUP, data.levelup);
});

// Detects Accepted and wrong attempts, records results and opens the next Random set.
CFU.processLevel = () => navigator.locks.request("cfu-level", async () => {
  const data = await CFU.load();
  if (!data.state) return;
  const subs = Object.values(data.state.subs).sort((x, y) => x[2] - y[2]);
  const log = data.levelLog;

  for (const mode of ["random", "topic"]) {
    const session = data.levelup[mode];
    if (!session) continue;
    for (const item of session.items) {
      if (!item.solvedAt) {
        const mine = subs.filter(s => CFU.key(s[0], s[1]) === item.key && s[2] * 1000 >= item.assignedAt - 60000);
        const ac = mine.findIndex(s => s[3] === "OK");
        if (ac < 0) continue;
        item.solvedAt = mine[ac][2] * 1000;
        item.wrong = mine.slice(0, ac).filter(s => !["COMPILATION_ERROR", "SKIPPED", "TESTING", "", "OK"].includes(s[3])).length;
        if (item.since) item.elapsed += Math.max(0, item.solvedAt - item.since);
        item.since = null;
      }
      const via = data.reviews[item.key]?.via || "alone";
      if (!item.done) {
        item.done = true;
        log.push({ key: item.key, topic: item.topic, difficulty: item.difficulty, seconds: Math.round(item.elapsed / 1000),
          wrong: item.wrong, solvedAt: item.solvedAt, via, viaAt: Date.now() });
      }
    }
  }
  await CFU.save(CFU.KEYS.LEVEL_LOG, { list: log });
  for (const mode of ["random", "topic"]) {
    if (!data.levelup[mode]?.items.every(i => i.done)) continue;
    data.levelup[mode] = null;
    if (mode === "random") data.levelup.random = CFU.buildSet({ ...data, levelLog: log }, CFU.analyze(data), null);
  }
  await CFU.save(CFU.KEYS.LEVELUP, data.levelup);
});
