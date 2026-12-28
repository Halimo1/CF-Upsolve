// Tags are grouped into topics. Editable from the UI; these are the defaults.
CFU.DEFAULT_TOPICS = {
  topics: [
    { id: "basics", name: "Basics & Implementation", tags: { "implementation": 0.2, "brute force": 0.2, "constructive algorithms": 0.3, "interactive": 0.8 } },
    { id: "greedy", name: "Greedy & Sorting", tags: { "greedy": 0.9, "sortings": 0.2, "two pointers": 0.8, "ternary search": 1 } },
    { id: "bsearch", name: "Binary Search", tags: { "binary search": 1 } },
    { id: "math", name: "Math & Number Theory", tags: { "math": 0.7, "number theory": 1, "combinatorics": 1, "probabilities": 1, "matrices": 1 } },
    { id: "ds", name: "Data Structures", tags: { "data structures": 1, "dsu": 1, "bitmasks": 0.6, "divide and conquer": 1 } },
    { id: "dp", name: "DP", tags: { "dp": 1 } },
    { id: "graphs", name: "Graphs & Trees", tags: { "graphs": 1, "trees": 1, "dfs and similar": 0.6, "shortest paths": 1, "graph matchings": 1 } },
    { id: "strings", name: "Strings", tags: { "strings": 1, "hashing": 1, "expression parsing": 0.8 } },
    { id: "geo", name: "Geometry & Games", tags: { "geometry": 1, "games": 1, "meet-in-the-middle": 1 } }
  ],
  excluded: ["2-sat", "fft", "flows", "string suffix structures", "chinese remainder theorem"]
};
CFU.TOPIC_SHARE = 0.75;

// Old default -> new default, for settings saved before version 2.
CFU.OLD_WEIGHTS = { "brute force": [0.3, 0.2], "sortings": [0.4, 0.2], "constructive algorithms": [0.4, 0.3],
  "math": [0.6, 0.7], "dfs and similar": [0.8, 0.6], "bitmasks": [0.8, 0.6] };

CFU.topicConfig = data => {
  const saved = data.topics;
  if (!saved) return CFU.DEFAULT_TOPICS;
  if (saved.version === 2) return saved;
  const upgrade = ([tag, w]) => [tag, CFU.OLD_WEIGHTS[tag]?.[0] === w ? CFU.OLD_WEIGHTS[tag][1] : w];
  return { ...saved, topics: saved.topics.map(t => ({ ...t, tags: Object.fromEntries(Object.entries(t.tags).map(upgrade)) })) };
};

// The topic holding at least 75% of the problem's mapped tag weight, or null.
CFU.topicOf = (config, tags) => {
  let total = 0;
  const sums = config.topics.map(topic => {
    const sum = tags.reduce((s, t) => s + (topic.tags[t] || 0), 0);
    total += sum;
    return sum;
  });
  if (!total) return null;
  const i = sums.findIndex(s => s / total >= CFU.TOPIC_SHARE - 1e-9);
  return i < 0 ? null : config.topics[i];
};

// Trouble per problem: never solved = 1, solved with difficulty = 0.5.
CFU.weakness = (a, entries) => {
  const t = { tried: 0, stuck: 0, hard: 0, fails: 0 };
  for (const [key, p] of entries) {
    const solved = Boolean(a.solved[key]);
    t.tried++;
    t.fails += p.fails;
    if (!solved) t.stuck++;
    else if (p.fails >= 2 || (!p.solvedInContest && p.fails >= 1)) t.hard++;
  }
  return { ...t, avgFails: t.tried ? t.fails / t.tried : 0, score: t.tried ? (t.stuck + 0.5 * t.hard + 1) / (t.tried + 4) : 0 };
};

CFU.topicStats = (data, a) => {
  const config = CFU.topicConfig(data);
  const groups = new Map([...config.topics, { id: "mixed", name: "Mixed (no topic reaches 75%)" }].map(t => [t.id, { topic: t, entries: [] }]));
  for (const [key, p] of Object.entries(a.perProblem)) {
    const tags = a.info(key).tags;
    if (tags.length) groups.get(CFU.topicOf(config, tags)?.id || "mixed").entries.push([key, p]);
  }
  return [...groups.values()].filter(g => g.entries.length).map(g => {
    const tags = [...new Set(g.entries.flatMap(([key]) => a.info(key).tags))];
    return {
      id: g.topic.id,
      name: g.topic.name,
      ...CFU.weakness(a, g.entries),
      pool: g.entries.filter(([key]) => !a.solved[key] && !data.skipped[key]).map(([key]) => a.info(key)),
      tags: tags.map(tag => ({ tag, ...CFU.weakness(a, g.entries.filter(([key]) => a.info(key).tags.includes(tag))) }))
        .sort((x, y) => y.score - x.score)
    };
  }).sort((x, y) => (x.id === "mixed") - (y.id === "mixed") || y.score - x.score);
};
