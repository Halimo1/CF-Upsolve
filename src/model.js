// Pure functions that derive everything from the stored submissions.
// state.subs[id] = [contestId, index, unixSeconds, verdict, participantType]

CFU.analyze = data => {
  const subs = data.state ? Object.values(data.state.subs) : [];
  const names = (data.state && data.state.names) || {};
  const problems = (data.problemset && data.problemset.problems) || {};
  subs.sort((a, b) => a[2] - b[2]);

  const perProblem = {};
  const contests = {};
  const gyms = {};
  for (const [cid, index, time, verdict, type] of subs) {
    const key = CFU.key(cid, index);
    const p = perProblem[key] || (perProblem[key] = { fails: 0, lastAcAt: 0, solvedAt: null, solvedInContest: false });
    const timed = type === "CONTESTANT" || type === "VIRTUAL" || type === "OUT_OF_COMPETITION";
    if (verdict === "OK") {
      if (!p.solvedAt) p.solvedAt = time * 1000;
      p.lastAcAt = time * 1000;
      if (timed) p.solvedInContest = true;
    } else if (!p.solvedAt && !["COMPILATION_ERROR", "SKIPPED", "TESTING", ""].includes(verdict)) {
      p.fails++;
    }
    if (timed && cid < 100000) contests[cid] = Math.max(contests[cid] || 0, time);
    if (cid >= 100000 && type === "VIRTUAL") gyms[cid] = Math.max(gyms[cid] || 0, time);
  }

  const solved = {};
  for (const [key, p] of Object.entries(perProblem)) {
    if (p.solvedAt) solved[key] = p.solvedAt;
  }

  // Div1/Div2 rounds share problems under neighbouring contest ids with the same name.
  const solvedByName = {};
  for (const key of Object.keys(solved)) {
    const { contestId } = CFU.parseKey(key);
    const name = problems[key]?.name || names[key];
    if (name) (solvedByName[name] || (solvedByName[name] = [])).push({ contestId, at: solved[key] });
  }
  for (const [key, info] of Object.entries(problems)) {
    if (solved[key]) continue;
    const { contestId } = CFU.parseKey(key);
    const twin = (solvedByName[info.name] || []).find(s => Math.abs(s.contestId - contestId) === 1);
    if (twin) solved[key] = twin.at;
  }

  const info = key => {
    const { contestId, index } = CFU.parseKey(key);
    const p = problems[key] || {};
    return {
      key, contestId, index,
      name: p.name || names[key] || data.manual[key]?.name || `${contestId}${index}`,
      rating: p.rating || null,
      tags: p.tags || []
    };
  };

  return { perProblem, solved, contests, gyms, problems, info };
};

// Newest contest first; problems inside a contest keep their order.
CFU.autoQueue = (data, a) => {
  const byContest = {};
  for (const key of Object.keys(a.problems)) {
    const { contestId, index } = CFU.parseKey(key);
    if (a.contests[contestId]) (byContest[contestId] || (byContest[contestId] = [])).push(index);
  }

  const items = [];
  const ids = Object.keys(byContest).sort((x, y) => a.contests[y] - a.contests[x]);
  for (const cid of ids) {
    const indexes = byContest[cid].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
    let highest = -1;
    indexes.forEach((idx, i) => { if (a.solved[CFU.key(cid, idx)]) highest = i; });
    // Everything missed below the highest solved one, plus the first open one above it.
    for (let i = 0; i < indexes.length; i++) {
      const key = CFU.key(cid, indexes[i]);
      if (a.solved[key] || data.skipped[key]) continue;
      items.push({ ...a.info(key), date: a.contests[cid] * 1000, source: "contest" });
      if (i > highest) break;
    }
  }
  return items;
};

CFU.manualQueue = (data, a) => Object.entries(data.manual)
  .filter(([key]) => !a.solved[key])
  .map(([key, m]) => ({ ...a.info(key), date: m.addedAt || 0, source: "manual" }))
  .sort((x, y) => y.date - x.date);

CFU.pending = (data, a) => {
  const seen = new Set();
  return [...CFU.manualQueue(data, a), ...CFU.autoQueue(data, a)]
    .filter(item => !seen.has(item.key) && seen.add(item.key));
};

CFU.passesFilter = (item, filter) => {
  if (filter.min !== "" && !(item.rating >= Number(filter.min))) return false;
  if (filter.max !== "" && !(item.rating !== null && item.rating <= Number(filter.max))) return false;
  if (filter.tags.length) {
    const has = t => item.tags.includes(t);
    return filter.mode === "all" ? filter.tags.every(has) : filter.tags.some(has);
  }
  return true;
};

