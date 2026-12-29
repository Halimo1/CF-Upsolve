// A tag's priority (1-100) decides the topic: the highest priority tag of a problem wins.
// Tags that are in no topic are blocked from Level Up.
CFU.DEFAULT_TOPICS = {
  version: 3,
  topics: [
    { id: "impl", name: "Implementation", tags: { "implementation": 10, "brute force": 20 } },
    { id: "constructive", name: "Constructive", tags: { "constructive algorithms": 50, "interactive": 90 } },
    { id: "greedy", name: "Greedy", tags: { "greedy": 60, "sortings": 20 } },
    { id: "search", name: "Search & Pointers", tags: { "binary search": 75, "two pointers": 70, "ternary search": 80 } },
    { id: "math", name: "Math", tags: { "math": 65, "combinatorics": 90, "probabilities": 95, "matrices": 85 } },
    { id: "nt", name: "Number Theory", tags: { "number theory": 90 } },
    { id: "ds", name: "Data Structures", tags: { "data structures": 80, "dsu": 85, "divide and conquer": 75 } },
    { id: "bits", name: "Bitmasks", tags: { "bitmasks": 65, "meet-in-the-middle": 90 } },
    { id: "dp", name: "DP", tags: { "dp": 100 } },
    { id: "graphs", name: "Graphs & Trees", tags: { "graphs": 90, "trees": 95, "dfs and similar": 70, "shortest paths": 97, "graph matchings": 98 } },
    { id: "strings", name: "Strings", tags: { "strings": 90, "hashing": 85, "expression parsing": 80 } },
    { id: "geometry", name: "Geometry", tags: { "geometry": 100 } },
    { id: "games", name: "Games", tags: { "games": 100 } }
  ]
};
CFU.RARE_TAGS = ["2-sat", "fft", "flows", "string suffix structures", "chinese remainder theorem", "schedules"];

// Settings saved by earlier versions use another format and are replaced.
CFU.topicConfig = data => data.topics?.version === 3 ? data.topics : CFU.DEFAULT_TOPICS;

CFU.topicOf = (config, tags) => {
  let best = null;
  let priority = 0;
  for (const topic of config.topics) {
    for (const tag of tags) {
      if ((topic.tags[tag] || 0) > priority) { best = topic; priority = topic.tags[tag]; }
    }
  }
  return best;
};

// Per topic: problems solved and how your submissions went.
CFU.topicStats = (data, a) => {
  const config = CFU.topicConfig(data);
  const count = {};
  for (const sub of Object.values(data.state?.subs || {})) {
    const [cid, index, , verdict] = sub;
    if (["COMPILATION_ERROR", "SKIPPED", "TESTING", ""].includes(verdict)) continue;
    const id = CFU.topicOf(config, a.info(CFU.key(cid, index)).tags)?.id;
    if (!id) continue;
    const c = count[id] || (count[id] = { subs: 0, ok: 0, solved: new Set() });
    c.subs++;
    if (verdict === "OK") { c.ok++; c.solved.add(CFU.key(cid, index)); }
  }
  return config.topics.map(t => {
    const c = count[t.id] || { subs: 0, ok: 0, solved: new Set() };
    return { id: t.id, name: t.name, subs: c.subs, solved: c.solved.size,
      accepted: c.subs ? c.ok / c.subs : 0, wrong: c.subs ? (c.subs - c.ok) / c.subs : 0 };
  }).sort((x, y) => !x.subs - !y.subs || x.accepted - y.accepted);
};

// Unsolved problems of this topic, close to what you solved lately (up to 200 above).
CFU.trainPool = (data, a, topicId) => {
  const config = CFU.topicConfig(data);
  const recent = Object.entries(a.perProblem)
    .filter(([key, p]) => p.solvedAt && a.info(key).rating)
    .sort((x, y) => y[1].solvedAt - x[1].solvedAt)
    .slice(0, 50)
    .map(([key]) => a.info(key).rating)
    .sort((x, y) => x - y);
  const level = recent[Math.floor(recent.length / 2)] || 800;
  const all = Object.keys(a.problems).filter(k => !a.solved[k] && !data.skipped[k]).map(a.info)
    .filter(i => i.rating && !i.tags.includes("*special") && CFU.topicOf(config, i.tags)?.id === topicId);
  const near = all.filter(i => i.rating >= level && i.rating <= level + 200);
  if (near.length) return near;
  const gap = Math.min(...all.map(i => Math.abs(i.rating - level)));
  return all.filter(i => Math.abs(i.rating - level) === gap);
};
