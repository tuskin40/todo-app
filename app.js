(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const fmt = (value, options = { month: "short", day: "numeric", year: "numeric" }) => {
    if (!value) return "";
    const d = new Date(`${value}T12:00:00`);
    return Number.isNaN(d.getTime())
      ? value
      : new Intl.DateTimeFormat(undefined, options).format(d);
  };
  const id = () =>
    crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const defaultSettings = {
    theme: "flat",
    mode: "light",
    border: "round",
    autoRotate: false,
    sort: "newest",
    view: "open",
  };
  let settings = { ...defaultSettings };
  try {
    const stored = JSON.parse(
      localStorage.getItem("interlard-settings") ||
        localStorage.getItem("daymark-settings") ||
        "{}",
    );
    const priorTheme = stored.theme;
    settings = {
      ...defaultSettings,
      ...stored,
      theme: ["neumorphism", "neobrutalism", "flat", "material"].includes(stored.theme)
        ? stored.theme
        : "flat",
      mode: stored.mode || (priorTheme === "dark" ? "dark" : "light"),
    };
  } catch {}
  let tasks = [];
  let fileHandle = null;
  let canWrite = false;
  let toastTimer;
  const dbOpen = () =>
    new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        resolve(null);
        return;
      }
      const req = indexedDB.open("daymark-file-links", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("handles");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  async function saveHandle(handle) {
    try {
      const db = await dbOpen();
      if (!db) return;
      const tx = db.transaction("handles", "readwrite");
      tx.objectStore("handles").put(handle, "data-file");
    } catch {}
  }
  async function readHandle() {
    try {
      const db = await dbOpen();
      if (!db) return null;
      return await new Promise((resolve, reject) => {
        const r = db.transaction("handles").objectStore("handles").get("data-file");
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => reject(r.error);
      });
    } catch {
      return null;
    }
  }
  function persistSettings() {
    localStorage.setItem("interlard-settings", JSON.stringify(settings));
    localStorage.removeItem("daymark-settings");
  }
  function applyTheme() {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.mode = settings.mode;
    document.documentElement.dataset.border = settings.border;
  }
  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }
  function setFileState(connected, message) {
    const el = $("#file-state");
    el.classList.toggle("connected", connected);
    el.innerHTML = `<i></i> ${message}`;
  }
  function normalizeTask(task) {
    const t = {
      id: task.id || id(),
      startDate: task.startDate || todayISO(),
      source: String(task.source || ""),
      description: String(task.description || ""),
      doneDate: task.doneDate || "",
      history: Array.isArray(task.history)
        ? task.history
            .map((h) => ({ date: h.date || todayISO(), status: String(h.status || "").trim() }))
            .filter((h) => h.status)
        : [],
    };
    if (!t.history.length)
      t.history = [{ date: t.startDate, status: t.doneDate ? "Done" : "Open" }];
    return t;
  }
  function serialized() {
    return JSON.stringify({ version: 1, tasks }, null, 2) + "\n";
  }
  async function writeData() {
    if (!fileHandle || !canWrite) return false;
    try {
      const writable = await fileHandle.createWritable();
      await writable.write(serialized());
      await writable.close();
      return true;
    } catch (error) {
      setFileState(false, "Could not save JSON file");
      toast("Could not save the JSON file. Check file access.");
      return false;
    }
  }
  async function changed(message = "Saved to JSON file") {
    render();
    const ok = await writeData();
    if (ok) toast(message);
    else if (fileHandle) toast("Changes are in this app. Reopen the JSON file to save them.");
  }
  function completed(task) {
    return Boolean(task.doneDate);
  }
  function latestHistory(task) {
    return [...task.history].sort((a, b) => b.date.localeCompare(a.date))[0];
  }
  function daysSinceStart(date) {
    const [y, m, d] = date.split("-").map(Number);
    const [ty, tm, td] = todayISO().split("-").map(Number);
    return Math.max(0, Math.floor((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86400000));
  }

  function render() {
    const open = tasks.filter((t) => !completed(t)),
      done = tasks.filter(completed);
    $("#all-count").textContent = tasks.length;
    $("#open-count").textContent = open.length;
    $("#done-count").textContent = done.length;
    const isDone = settings.view === "done",
      isAll = settings.view === "all";
    $("#list-title").innerHTML =
      `${isAll ? "All" : isDone ? "Done" : "Open"} tasks <span id="visible-count">0</span>`;
    $("#list-eyebrow").textContent = isAll
      ? "ALL TASKS"
      : isDone
        ? "THE FINISHED LIST"
        : "YOUR LIST";
    document
      .querySelectorAll(".stat-card")
      .forEach((card) => card.classList.toggle("active", card.dataset.view === settings.view));
    const query = $("#search").value.trim().toLowerCase();
    let list = (isAll ? tasks : isDone ? done : open).filter((t) =>
      [
        t.startDate,
        t.source,
        t.description,
        t.doneDate,
        ...t.history.flatMap((h) => [h.date, h.status]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
    const sort = $("#sort").value;
    list.sort((a, b) =>
      sort === "oldest"
        ? a.startDate.localeCompare(b.startDate)
        : sort === "source"
          ? a.source.localeCompare(b.source)
          : sort === "description"
            ? a.description.localeCompare(b.description)
            : b.startDate.localeCompare(a.startDate),
    );
    $("#visible-count").textContent = list.length;
    const holder = $("#task-list");
    holder.replaceChildren();
    list.forEach((task) => {
      const row = document.createElement("tr");
      row.className = `task-row${completed(task) ? " is-done" : ""}`;
      row.tabIndex = 0;
      row.setAttribute("aria-label", `${task.description}, ${completed(task) ? "done" : "open"}`);
      const checkCell = document.createElement("td");
      checkCell.className = "check-col";
      const checkbox = document.createElement("button");
      checkbox.className = "checkmark";
      checkbox.type = "button";
      checkbox.setAttribute("aria-label", completed(task) ? "Mark as open" : "Mark as done");
      checkbox.textContent = completed(task) ? "✓" : "";
      checkbox.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleDone(task.id);
      });
      checkCell.append(checkbox);
      const startCell = document.createElement("td");
      startCell.className = "date-col";
      startCell.textContent = fmt(task.startDate, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      const daysCell = document.createElement("td");
      daysCell.className = "days-col";
      daysCell.textContent = String(daysSinceStart(task.startDate));
      const sourceCell = document.createElement("td");
      sourceCell.textContent = task.source || "—";
      sourceCell.className = task.source ? "source-cell" : "muted-cell";
      const descriptionCell = document.createElement("td");
      descriptionCell.textContent = task.description;
      descriptionCell.className = "description-cell";
      const statusCell = document.createElement("td");
      const latest = latestHistory(task);
      if (latest) {
        const wrap = document.createElement("div");
        wrap.className = "status-wrap";
        const date = document.createElement("small");
        date.className = "status-date";
        date.textContent = fmt(latest.date, { month: "short", day: "numeric" });
        const status = document.createElement("span");
        status.className = "status-chip";
        status.textContent = latest.status;
<<<<<<< HEAD
=======
        const count = document.createElement('small');
        count.className = 'status-count';
        count.textContent = task.history.length + ' updates';
        count.setAttribute('aria-label', task.history.length + ' status updates');
>>>>>>> cd658e8 (V0.8.2)
        const tooltip = document.createElement("div");
        tooltip.className = "history-tooltip";
        tooltip.setAttribute("role", "tooltip");
        [...task.history]
          .sort((a, b) => b.date.localeCompare(a.date))
          .forEach((item) => {
            const line = document.createElement("div");
            const when = document.createElement("time");
            when.textContent = fmt(item.date, {
              month: "short",
              day: "numeric",
              year: "numeric",
            });
            const label = document.createElement("span");
            label.textContent = item.status;

            line.append(label, when);
            tooltip.append(line);
          });
        const showTip = () => {
          const rect = wrap.getBoundingClientRect();
          tooltip.style.left = `${rect.left + rect.width / 2}px`;
          tooltip.style.top = `${Math.max(8, rect.top - 8)}px`;
          tooltip.classList.add("visible");
        };
        const hideTip = () => tooltip.classList.remove("visible");
        wrap.addEventListener("mouseenter", showTip);
        wrap.addEventListener("mouseleave", hideTip);
<<<<<<< HEAD
        wrap.append(status, date, tooltip);
=======
        wrap.append(status, date, count, tooltip);
>>>>>>> cd658e8 (V0.8.2)
        statusCell.append(wrap);
      }
      const doneCell = document.createElement("td");
      doneCell.className = "date-col";
      doneCell.textContent = task.doneDate
        ? fmt(task.doneDate, { month: "short", day: "numeric", year: "numeric" })
        : "—";
      if (!task.doneDate) doneCell.classList.add("muted-cell");
      const actions = document.createElement("td");
      actions.className = "actions-col";
      const duplicate = document.createElement("button");
      duplicate.type = "button";
      duplicate.className = "row-action";
      duplicate.setAttribute("aria-label", "Duplicate task");
      duplicate.title = "Duplicate task";
      duplicate.innerHTML =
        '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="10" rx="1.5"></rect><path d="M5 13H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v1"></path></svg>';
      duplicate.addEventListener("click", (e) => {
        e.stopPropagation();
        const copy = normalizeTask({
          ...task,
          id: id(),
          startDate: todayISO(),
          doneDate: "",
          history: [{ date: todayISO(), status: "Open" }],
        });
        tasks.push(copy);
        changed("Task duplicated");
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "row-action delete-action";
      remove.setAttribute("aria-label", "Delete task");
      remove.title = "Delete task";
      remove.innerHTML =
        '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 6h11M8 6V4h4v2m-6 0 .7 10h6.6L14 6m-4 3v4m-2-4v4m4-4v4"></path></svg>';
      remove.addEventListener("click", (e) => {
        e.stopPropagation();
        if (confirm("Delete this task? This change will be saved to your JSON file.")) {
          tasks = tasks.filter((t) => t.id !== task.id);
          changed("Task deleted");
        }
      });
      actions.append(duplicate, remove);
      row.append(
        checkCell,
        startCell,
        daysCell,
        sourceCell,
        descriptionCell,
        statusCell,
        doneCell,
        actions,
      );
      row.addEventListener("click", () => openTask(task));
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target === row) {
          e.preventDefault();
          openTask(task);
        }
      });
      holder.append(row);
    });
    $("#empty").classList.toggle("show", list.length === 0);
    $(".table-wrap").style.display = list.length ? "" : "none";
    $("#empty-title").textContent = query
      ? "No tasks found."
      : isDone
        ? "Nothing finished just yet."
        : "A fresh start.";
    $("#empty-copy").textContent = query
      ? "Try another word or search for a date."
      : isDone
        ? "Completed tasks will find their way here."
        : "Add a task and give it a place in your day.";
    $("#empty-add").style.display = !query && !isDone ? "" : "none";
  }
  function addHistoryRow(value = { date: todayISO(), status: "" }) {
    const row = document.createElement("div");
    row.className = "history-row";
    const date = document.createElement("input");
    date.type = "date";
    date.value = value.date || todayISO();
    date.setAttribute("aria-label", "Status date");
    const status = document.createElement("input");
    status.type = "text";
    status.value = value.status || "";
    status.placeholder = "Status";
    status.maxLength = 80;
    status.setAttribute("aria-label", "Status text");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove status update");
    remove.textContent = "×";
    remove.addEventListener("click", () => {
      row.remove();
    });
    row.append(date, status, remove);
    $("#history-fields").append(row);
  }
  function openTask(task = null) {
    $("#task-form").reset();
    $("#history-fields").replaceChildren();
    $("#task-id").value = task?.id || "";
    $("#dialog-title").textContent = task ? "Edit task" : "New task";
    $("#source").value = task?.source || "";
    $("#description").value = task?.description || "";
    $("#start-date").value = task?.startDate || todayISO();
    $("#done-date").value = task?.doneDate || "";
    (task?.history || [{ date: todayISO(), status: "Open" }]).forEach(addHistoryRow);
    $("#task-dialog").showModal();
    setTimeout(() => $("#description").focus(), 50);
  }
  async function toggleDone(taskId) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const nowDone = !completed(task);
    task.doneDate = nowDone ? todayISO() : "";
    task.history.push({ date: todayISO(), status: nowDone ? "Done" : "Open" });
    await changed(nowDone ? "Task marked done" : "Task reopened");
  }
  async function openPickedFile(handle) {
    fileHandle = handle;
    try {
      if (handle.queryPermission) {
        let p = await handle.queryPermission({ mode: "readwrite" });
        if (p !== "granted") p = await handle.requestPermission({ mode: "readwrite" });
        canWrite = p === "granted";
      } else canWrite = true;
      const file = await handle.getFile();
      const parsed = JSON.parse(await file.text());
      const raw = Array.isArray(parsed) ? parsed : parsed.tasks;
      if (!Array.isArray(raw)) throw Error("This JSON file should contain a tasks array.");
      tasks = raw.map(normalizeTask);
      await saveHandle(handle);
      setFileState(true, canWrite ? handle.name : `${handle.name} · read only`);
      render();
      toast(`Opened ${handle.name}`);
    } catch (error) {
      fileHandle = null;
      canWrite = false;
      setFileState(false, "Could not open JSON file");
      toast(
        error instanceof SyntaxError
          ? "That file is not valid JSON."
          : "Could not open this JSON file.",
      );
    }
  }
  async function chooseFile() {
    if ("showOpenFilePicker" in window) {
      try {
        const [handle] = await showOpenFilePicker({
          multiple: false,
          types: [{ description: "JSON data", accept: { "application/json": [".json"] } }],
        });
        if (handle) await openPickedFile(handle);
      } catch (error) {
        if (error.name !== "AbortError") toast("Could not open file picker.");
      }
    } else $("#json-input").click();
  }
  async function createFile() {
    const empty = { version: 1, tasks: [] };
    if ("showSaveFilePicker" in window) {
      try {
        const handle = await showSaveFilePicker({
          suggestedName: "interlard-tasks.json",
          types: [{ description: "JSON data", accept: { "application/json": [".json"] } }],
        });
        fileHandle = handle;
        canWrite = true;
        tasks = [];
        await saveHandle(handle);
        await writeData();
        setFileState(true, handle.name);
        render();
        toast("Your task file is ready");
      } catch (error) {
        if (error.name !== "AbortError") toast("Could not create the file.");
      }
    } else {
      const blob = new Blob([JSON.stringify(empty, null, 2) + "\n"], { type: "application/json" });
      downloadBlob(blob, "interlard-tasks.json");
      toast("JSON file downloaded. Open it to start using it.");
    }
  }
  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadCopy() {
    downloadBlob(
      new Blob([serialized()], { type: "application/json" }),
      fileHandle?.name || "interlard-tasks.json",
    );
    toast("Downloaded a JSON copy");
  }
  function saveTask(event) {
    event.preventDefault();
    const taskId = $("#task-id").value;
    const rows = [...$("#history-fields").querySelectorAll(".history-row")]
      .map((row) => ({
        date: row.children[0].value || todayISO(),
        status: row.children[1].value.trim(),
      }))
      .filter((h) => h.status);
    if (!rows.length) {
      toast("Add at least one status update.");
      return;
    }
    const existing = tasks.find((t) => t.id === taskId);
    const task = normalizeTask({
      id: taskId || id(),
      startDate: $("#start-date").value,
      source: $("#source").value.trim(),
      description: $("#description").value,
      doneDate: $("#done-date").value,
      history: rows,
    });
    if (task.doneDate && !task.history.some((h) => h.status.toLowerCase() === "done"))
      task.history.push({ date: task.doneDate, status: "Done" });
    if (existing) tasks = tasks.map((t) => (t.id === taskId ? task : t));
    else tasks.push(task);
    $("#task-dialog").close();
    changed(existing ? "Task updated" : "Task added");
  }
  document
    .querySelectorAll("[data-close]")
    .forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
  document.querySelectorAll("dialog").forEach((dialog) =>
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    }),
  );
  $("#task-form").addEventListener("submit", saveTask);
  $("#add-task").addEventListener("click", () => openTask());
  $("#empty-add").addEventListener("click", () => openTask());
  $("#search").addEventListener("input", render);
  $("#sort").addEventListener("change", render);
  document.querySelectorAll(".stat-card").forEach((button) =>
    button.addEventListener("click", () => {
      settings.view = button.dataset.view;
      persistSettings();
      document
        .querySelectorAll(".stat-card")
        .forEach((b) => b.classList.toggle("active", b === button));
      render();
    }),
  );
  $("#add-history").addEventListener("click", () => addHistoryRow());
  $("#settings-toggle").addEventListener("click", () => {
    $("#theme").value = settings.theme;
    $("#mode").value = settings.mode;
    $("#border-shape").value = settings.border;
    $("#auto-rotate").checked = settings.autoRotate;
    $("#setting-sort").value = settings.sort;
    $("#settings-dialog").showModal();
  });
  $("#settings-form").addEventListener("submit", (e) => {
    e.preventDefault();
    settings.theme = $("#theme").value;
    settings.mode = $("#mode").value;
    settings.border = $("#border-shape").value;
    settings.autoRotate = $("#auto-rotate").checked;
    settings.lastTheme = settings.theme;
    settings.sort = $("#setting-sort").value;
    $("#sort").value = settings.sort;
    persistSettings();
    applyTheme();
    render();
    $("#settings-dialog").close();
    toast("Settings saved");
  });
  $("#open-file").addEventListener("click", chooseFile);
  $("#new-file").addEventListener("click", createFile);
  $("#download-file").addEventListener("click", downloadCopy);
  $("#json-input").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const raw = Array.isArray(parsed) ? parsed : parsed.tasks;
      if (!Array.isArray(raw)) throw Error();
      tasks = raw.map(normalizeTask);
      fileHandle = null;
      canWrite = false;
      setFileState(false, `${file.name} · import only`);
      render();
      toast("Imported tasks. Download a copy to save changes.");
    } catch {
      toast("That file is not valid Interlard.io JSON.");
    }
    e.target.value = "";
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      $("#search").focus();
    }
    if (e.key === "Escape") document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  });
  $("#today-label").textContent = fmt(todayISO(), { month: "short", day: "numeric" });
  $("#today-sub").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(
    new Date(),
  );
  applyTheme();
  $("#sort").value = settings.sort;
  document
    .querySelectorAll(".stat-card")
    .forEach((b) => b.classList.toggle("active", b.dataset.view === settings.view));
  (async () => {
    const handle = await readHandle();
    if (handle) {
      let permitted = false;
      try {
        permitted = (await handle.queryPermission({ mode: "readwrite" })) === "granted";
      } catch {}
      if (permitted) await openPickedFile(handle);
      else setFileState(false, "Reconnect your JSON file");
    }
    render();
  })();
})();
