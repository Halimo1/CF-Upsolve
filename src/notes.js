// Notes per problem: idea, code link and free text.
CFU.readNote = raw => (typeof raw === "string" ? { idea: raw } : raw || {});

CFU.hasNote = raw => Object.values(CFU.readNote(raw)).some(Boolean);

CFU.openNote = async (key, title) => {
  document.querySelector(".cf-ext-modal")?.remove();
  const data = await CFU.load();
  const note = CFU.readNote(data.notes[key]);
  const solved = Boolean(CFU.analyze(data).solved[key]);
  const current = data.reviews[key]?.via || "";

  const modal = document.createElement("div");
  modal.className = "cf-ext-modal cf-ext-root";
  modal.innerHTML = `
    <div class="cf-ext-dialog">
      <div class="cf-ext-header-row"><strong>${solved ? "Review" : "Notes"}: ${CFU.esc(title)}</strong></div>
      ${solved ? `<label>How did you solve it?<select name="via">
        <option value="">Choose...</option>
        ${Object.entries(CFU.VIA).map(([v, l]) => `<option value="${v}" ${v === current ? "selected" : ""}>${l}</option>`).join("")}
      </select></label>` : ""}
      <label>Solution idea<textarea name="idea" rows="5" dir="auto">${CFU.esc(note.idea)}</textarea></label>
      <label>Code link<input type="url" name="link" placeholder="https://..." value="${CFU.esc(note.link)}"></label>
      <label>What I missed<textarea name="lesson" rows="3" dir="auto">${CFU.esc(note.lesson)}</textarea></label>
      <div class="cf-ext-actions">
        ${/^https?:\/\//i.test(note.link || "") ? `<a href="${CFU.esc(note.link)}" target="_blank" rel="noopener">Open code</a>` : ""}
        <button type="button" class="cf-ext-btn" data-act="modalSave">Save</button>
        <button type="button" class="cf-ext-btn" data-act="modalCancel">Cancel</button>
      </div>
    </div>`;

  modal.addEventListener("click", async e => {
    const act = e.target.dataset.act;
    if (act === "modalCancel") modal.remove();
    if (act !== "modalSave") return;
    const value = {};
    modal.querySelectorAll("input[name], textarea[name]").forEach(f => { value[f.name] = f.value.trim(); });
    await CFU.update(CFU.KEYS.NOTES, notes => {
      if (CFU.hasNote(value)) notes[key] = value;
      else delete notes[key];
    });
    const via = modal.querySelector("select[name=via]")?.value;
    if (via) await CFU.saveVia(key, via);
    modal.remove();
    CFU.changed();
  });

  document.body.appendChild(modal);
  modal.querySelector("select, textarea").focus();
};

CFU.noteButton = (notes, item) =>
  `<button type="button" class="cf-ext-btn" data-act="note" data-key="${CFU.esc(item.key)}" data-title="${CFU.esc(item.name)}">${CFU.hasNote(notes[item.key]) ? "📝 Notes ✓" : "📝 Note"}</button>`;
