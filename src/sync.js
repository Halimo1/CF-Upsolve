// Sync policy: submissions are fetched incrementally, big lists are cached.
CFU.AUTO_SYNC_MS = 15 * 60 * 1000;
CFU.PROBLEMSET_TTL = 24 * 3600 * 1000;
CFU.FULL_SYNC_TTL = 7 * 24 * 3600 * 1000; // catches rejudges and hacks

CFU.fetchSubmissions = async (handle, prev, full) => {
  const subs = full ? {} : { ...prev.subs };
  const names = full ? {} : { ...prev.names };
  const pending = [];
  let from = 1;
  let count = full ? 10000 : 50;
  let maxId = full ? 0 : prev.watermark;

  for (;;) {
    const batch = await CFU.api("user.status", { handle, from, count });
    for (const s of batch) {
      const cid = s.contestId;
      const idx = s.problem && s.problem.index;
      maxId = Math.max(maxId, s.id);
      if (!s.verdict || s.verdict === "TESTING") pending.push(s.id);
      if (!cid || !idx) continue;
      subs[s.id] = [cid, idx, s.creationTimeSeconds, s.verdict || "", s.author?.participantType || ""];
      names[CFU.key(cid, idx)] = s.problem.name;
    }
    const reachedKnown = !full && batch.some(s => s.id <= prev.watermark);
    if (batch.length < count || reachedKnown) break;
    from += count;
    count = full ? 10000 : 1000;
  }

  // Keep the watermark below anything still being judged so it is fetched again.
  const watermark = pending.length ? Math.min(...pending) - 1 : maxId;
  return { subs, names, watermark };
};

CFU.fetchProblemset = async () => {
  const result = await CFU.api("problemset.problems");
  const problems = {};
  for (const p of result.problems) {
    problems[CFU.key(p.contestId, p.index)] = { name: p.name, rating: p.rating || null, tags: p.tags || [] };
  }
  const value = { fetchedAt: Date.now(), problems };
  await CFU.save(CFU.KEYS.PROBLEMSET, value);
  return value;
};

// Gym names are fetched once and then cached.
CFU.fillGyms = async (gymIds, gymInfo) => {
  if (!gymIds.some(id => !gymInfo[id]?.name)) return;
  const list = await CFU.api("contest.list", { gym: true });
  const names = new Map(list.map(g => [g.id, g.name]));
  for (const id of gymIds) gymInfo[id] = { name: names.get(Number(id)) || `Gym ${id}` };
  await CFU.save(CFU.KEYS.GYMS, gymInfo);
};

// Move tracked problems that got solved into the Upsolved list.
CFU.reconcile = async (before, after) => {
  const a = CFU.analyze(after);
  const found = {};
  if (before.state && before.state.handle === after.state.handle) {
    for (const item of CFU.pending(before, CFU.analyze(before))) {
      if (a.solved[item.key]) found[item.key] = item;
    }
  } else if (before.oldState) {
    // First run after updating from version 1.
    for (const key of Object.keys(before.manual)) if (a.solved[key]) found[key] = a.info(key);
  }
  for (const key of Object.keys(after.manual)) if (a.solved[key]) found[key] = a.info(key);
  // Also from history: took part in the contest, then solved it in practice.
  for (const [key, p] of Object.entries(a.perProblem)) {
    const { contestId } = CFU.parseKey(key);
    if (p.solvedAt && !p.solvedInContest && a.contests[contestId] && a.contests[contestId] * 1000 < p.solvedAt) {
      found[key] = a.info(key);
    }
  }

  await CFU.update(CFU.KEYS.UPSOLVED, up => {
    for (const [key, i] of Object.entries(found)) {
      up[key] = up[key] || {
        contestId: i.contestId, index: i.index, name: i.name, rating: i.rating, tags: i.tags,
        solvedAt: a.solved[key]
      };
    }
  });
  await CFU.update(CFU.KEYS.MANUAL, manual => {
    for (const key of Object.keys(manual)) if (a.solved[key]) delete manual[key];
  });
};

CFU.syncing = false;
CFU.lastError = null;

// force: check even if the last sync is recent. maxAge: how recent counts as fresh.
CFU.sync = ({ force = false, full = false, maxAge = CFU.AUTO_SYNC_MS } = {}) =>
  navigator.locks.request("cfu-sync", async () => {
    const handle = CFU.getHandle();
    if (!handle) return false;

    const data = await CFU.load();
    const prev = data.state && data.state.handle === handle ? data.state : null;
    const fresh = prev && Date.now() - prev.syncedAt < maxAge;
    if (fresh && !force && !full) return false;

    const needFull = full || !prev || Date.now() - prev.fullSyncedAt > CFU.FULL_SYNC_TTL;
    CFU.syncing = true;
    CFU.lastError = null;
    CFU.changed();
    try {
      const next = await CFU.fetchSubmissions(handle, prev, needFull);
      const state = {
        handle, ...next,
        syncedAt: Date.now(),
        fullSyncedAt: needFull ? Date.now() : prev.fullSyncedAt
      };

      let problemset = data.problemset;
      const age = problemset ? Date.now() - problemset.fetchedAt : Infinity;
      const unknownContest = Object.values(state.subs)
        .some(s => s[0] < 100000 && !problemset?.problems[CFU.key(s[0], s[1])]);
      if (age > CFU.PROBLEMSET_TTL || (unknownContest && age > 3600 * 1000)) {
        problemset = await CFU.fetchProblemset();
      }

      await CFU.save(CFU.KEYS.STATE, state);
      if (prev) await CFU.queuePrompts(data, { ...data, state, problemset });
      await CFU.reconcile(data, { ...data, state, problemset, manual: (await CFU.load()).manual });
      if (data.oldState) await chrome.storage.local.remove(CFU.KEYS.OLD_STATE);
      await CFU.processLevel();
      CFU.changed();

      await CFU.fillGyms(Object.keys(CFU.analyze({ ...data, state, problemset }).gyms), data.gymInfo);
      return true;
    } catch (e) {
      console.error("[CF Upsolve] sync failed", e);
      CFU.lastError = e.message || "network error";
      return false;
    } finally {
      CFU.syncing = false;
      CFU.changed();
    }
  });

// Syncs on every page load and when you return to the tab. The 5s guard only stops
// several tabs opened together from repeating the same request.
CFU.startAutoSync = () => {
  const tick = maxAge => { if (!document.hidden) CFU.sync({ maxAge }).catch(console.error); };
  document.addEventListener("visibilitychange", () => tick(20 * 1000));
  setInterval(() => tick(CFU.AUTO_SYNC_MS), 60 * 1000);
  CFU.sync({ maxAge: 5000 }).catch(console.error);
};
