// Every API call goes through one queue: one request at a time, >= 2.1s apart, across all tabs.
CFU.API_GAP_MS = 2100;

CFU.sleep = ms => new Promise(r => setTimeout(r, ms));

CFU.api = async (method, params = {}) => {
  const url = `https://codeforces.com/api/${method}?${new URLSearchParams(params)}`;
  let lastError;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const data = await navigator.locks.request("cfu-api", async () => {
        const stored = await chrome.storage.local.get(CFU.KEYS.LAST_REQUEST);
        const wait = (stored[CFU.KEYS.LAST_REQUEST] || 0) + CFU.API_GAP_MS - Date.now();
        if (wait > 0) await CFU.sleep(Math.min(wait, CFU.API_GAP_MS));
        try {
          const res = await fetch(url);
          return await res.json();
        } finally {
          await CFU.save(CFU.KEYS.LAST_REQUEST, Date.now());
        }
      });
      if (data.status === "OK") return data.result;
      lastError = new Error(data.comment || "Codeforces API error");
      // Only a rate limit is worth retrying; other failures will not change.
      if (!/limit/i.test(data.comment || "")) break;
    } catch (e) {
      lastError = e; // network error or an HTML error page
    }
    await CFU.sleep(CFU.API_GAP_MS * (attempt + 1));
  }
  throw lastError;
};
