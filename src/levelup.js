// Level Up: its own ratings, built only from problems solved inside it.
CFU.SET_SIZE = 5;
CFU.DISCOUNT_BEFORE_CONTEST = 1775;
CFU.CORRECTION_MS = 24 * 3600 * 1000;

CFU.effective = (contestId, rating) =>
  contestId < CFU.DISCOUNT_BEFORE_CONTEST ? Math.round(rating * 0.8) : rating;

CFU.MIN_DIFFICULTY = 640;
CFU.DEFAULT_PACE = 20 * 60;

// How much longer a problem should take than one at your own level (doubles every +300).
CFU.hardness = (difficulty, rating) =>
  2 ** Math.max(-2, Math.min(2, (difficulty - Math.max(rating, CFU.MIN_DIFFICULTY)) / 300));

CFU.median = list => [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)];

// Expected seconds: your usual pace (this topic, else all topics, else 20 min) times hardness.
CFU.expectedTime = (difficulty, topic, paces) => {
  const own = topic?.pace?.length ? topic.pace : paces;
  const usual = own.length ? CFU.median(own) : CFU.DEFAULT_PACE;
  return Math.round(Math.max(180, Math.min(7200, usual * CFU.hardness(difficulty, topic?.rating || 0))));
};

// Replays the finished problems, so a corrected choice recalculates cleanly.
// ratio = your time / expected time.
//  Alone: ratio <= 1.25 moves you up (at least to the difficulty +100, or +150 when very fast),
//         <= 2 gives +30, <= 3 gives -20, slower gives -60.
//  Hint: -40 (-90 if over twice the expected time). AI / Editorial: -100 (-150 if slow).
//  Each wrong attempt: -10, at most -40.
CFU.topicRatings = (data, a) => {
  const config = CFU.topicConfig(data);
  const out = {};
  const paces = [];
  for (const r of [...data.levelLog].sort((x, y) => x.solvedAt - y.solvedAt)) {
    const id = CFU.topicOf(config, a.info(r.key).tags)?.id || r.topic;
    const t = out[id] || (out[id] = { rating: 0, count: 0, pace: [], seconds: 0, timed: 0 });
    const expected = r.expected || CFU.expectedTime(r.difficulty, t, paces);
    const ratio = r.seconds > 0 ? r.seconds / expected : 1;
    const penalty = Math.min(40, 10 * r.wrong);
    let next;
    if (r.via === "alone") {
      if (ratio <= 1.25) {
        const fast = r.seconds > 0 && ratio <= 0.6;
        const timed = r.seconds > 0;
        next = Math.max(t.rating + (fast ? 150 : timed ? 100 : 60), timed ? r.difficulty + (fast ? 150 : 100) : 0) - penalty;
      } else next = t.rating + (ratio <= 2 ? 30 : ratio <= 3 ? -20 : -60) - penalty;
    } else if (r.via === "hint") next = t.rating - (ratio > 2 ? 90 : 40) - penalty;
    else next = t.rating - (ratio > 2 ? 150 : 100) - penalty;
    next = Math.round(Math.max(0, next));
    r.delta = next - t.rating;
    if (r.seconds > 0 && r.via === "alone") {
      const pace = r.seconds / CFU.hardness(r.difficulty, t.rating);
      t.pace = [...t.pace, pace].slice(-15);
      paces.push(pace);
    }
    t.rating = next;
    t.count++;
    if (r.seconds > 0) { t.seconds += r.seconds; t.timed++; }
  }
  Object.defineProperty(out, "paces", { value: paces.slice(-30) });
  return out;
};

// Unsolved (never OK), rated problems without blocked tags.
CFU.levelCandidates = (data, a, taken) => {
  const config = CFU.topicConfig(data);
  const byTopic = {};
  for (const key of Object.keys(a.problems)) {
    if (a.solved[key] || taken.has(key)) continue;
    const info = a.info(key);
    if (!info.rating || info.tags.some(t => !config.topics.some(x => x.tags[t]))) continue;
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
  const ratings = CFU.topicRatings(data, a);
  const taken = new Set([data.levelup.random, data.levelup.topic].flatMap(s => s?.items.map(i => i.key) || []));
  const byTopic = CFU.levelCandidates(data, a, taken);
  const items = [];
  while (items.length < CFU.SET_SIZE) {
    const id = topicId || CFU.pickRandom(Object.keys(byTopic).filter(k => byTopic[k].length));
    const pick = id && CFU.pickForRating(byTopic[id] || [], ratings[id]?.rating || 0);
    if (!pick) break;
    byTopic[id] = byTopic[id].filter(p => p.key !== pick.key);
    items.push({ ...pick, topic: id, expected: CFU.expectedTime(pick.difficulty, ratings[id], ratings.paces), assignedAt: Date.now(), elapsed: 0, since: null, solvedAt: null, wrong: 0, done: false });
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
        log.push({ key: item.key, topic: item.topic, difficulty: item.difficulty, expected: item.expected, seconds: Math.round(item.elapsed / 1000),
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
