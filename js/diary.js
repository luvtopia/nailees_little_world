(() => {
   const shell = window.NAILE_SHELL;
   const form = document.getElementById("diary-form");
   const titleInput = document.getElementById("entry-title");
   const contentInput = document.getElementById("entry-content");
   const entryList = document.getElementById("entry-list");
   const emptyList = document.getElementById("empty-list");
   const entryCount = document.getElementById("entry-count");
   const entryDate = document.getElementById("entry-date");
   const status = document.getElementById("diary-status");
   const newButton = document.getElementById("new-entry");
   const deleteButton = document.getElementById("delete-entry");
   const saveButton = form.querySelector('[type="submit"]');
   const LEGACY_STORAGE_KEY = "naile_diary_entries_v1";
   const MIGRATION_KEY = "naile_diary_entries_migrated_v1";

   let entries = [];
   let dailyMoods = [];
   let selectedId = null;

   function showStatus(message, isError = false) {
      status.textContent = message;
      status.classList.toggle("is-error", isError);
   }

   function localDateKey(value = new Date()) {
      const date = value instanceof Date ? value : new Date(value);
      if (!Number.isFinite(date.getTime())) {
         throw new Error("A diary entry has an invalid creation date.");
      }
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${date.getFullYear()}-${month}-${day}`;
   }

   function readLegacyEntries() {
      const stored = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (stored === null) return [];

      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed) || parsed.some((entry) =>
         !entry || typeof entry.id !== "string" ||
         typeof entry.title !== "string" ||
         typeof entry.content !== "string" ||
         typeof entry.createdAt !== "string" ||
         typeof entry.updatedAt !== "string"
      )) {
         throw new Error("Saved local Diary data has an unexpected format.");
      }

      return parsed.map((entry) => ({
         ...entry,
         moodDate: entry.moodDate || localDateKey(entry.createdAt),
      }));
   }

   function formatDate(value) {
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return value;
      return date.toLocaleString(undefined, {
         dateStyle: "medium",
         timeStyle: "short",
      });
   }

   function renderEntries() {
      entryList.replaceChildren();
      const sortedEntries = [...entries].sort((a, b) =>
         new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      entryCount.textContent = `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`;
      emptyList.hidden = entries.length > 0;

      sortedEntries.forEach((entry) => {
         const item = document.createElement("li");
         const button = document.createElement("button");
         const title = document.createElement("strong");
         const date = document.createElement("small");

         button.type = "button";
         button.className = "diary-entry-button";
         button.classList.toggle("is-selected", entry.id === selectedId);
         button.dataset.entryId = entry.id;
         title.textContent = entry.title;
         date.textContent = formatDate(entry.updatedAt);
         button.append(title, date);
         item.append(button);
         entryList.append(item);
      });
   }

   function moodForEntry(entry) {
      return dailyMoods.find((mood) => mood.date === entry.moodDate);
   }

   function startNewEntry() {
      selectedId = null;
      form.reset();
      entryDate.textContent = "A new page starts here.";
      saveButton.textContent = "save entry ♡";
      deleteButton.hidden = true;
      showStatus("");
      renderEntries();
      titleInput.focus();
   }

   function selectEntry(id) {
      const entry = entries.find((item) => item.id === id);
      if (!entry) return;

      selectedId = id;
      titleInput.value = entry.title;
      contentInput.value = entry.content;
      const mood = moodForEntry(entry);
      const moodText = mood ? ` · Mood that day: ${mood.label}` : " · Mood was not recorded";
      entryDate.textContent = `Last saved ${formatDate(entry.updatedAt)}${moodText}`;
      saveButton.textContent = "save changes ♡";
      deleteButton.hidden = false;
      showStatus("");
      renderEntries();
   }

   async function migrateLegacyEntries() {
      if (localStorage.getItem(MIGRATION_KEY) === "complete") return 0;

      const legacyEntries = readLegacyEntries();
      let importedCount = 0;

      for (const legacyEntry of legacyEntries) {
         if (entries.some((entry) => entry.id === legacyEntry.id)) continue;
         const importedEntry = await shell.saveDiaryEntry(legacyEntry);
         entries.push(importedEntry);
         importedCount += 1;
      }

      localStorage.setItem(MIGRATION_KEY, "complete");
      return importedCount;
   }

   async function loadEntries() {
      if (!shell) {
         showStatus("Open the site through its main page to use cloud storage.", true);
         return;
      }

      showStatus("Loading saved entries...");
      try {
         const data = await shell.loadCloudData();
         entries = data.diaryEntries.slice();
         dailyMoods = data.dailyMoods.slice();

         let importedCount = 0;
         try {
            importedCount = await migrateLegacyEntries();
         } catch (error) {
            console.error("Could not migrate local Diary entries:", error);
            showStatus(`Entries loaded, but local import failed: ${error.message}`, true);
         }

         const refreshedData = await shell.loadCloudData();
         dailyMoods = refreshedData.dailyMoods.slice();
         renderEntries();
         if (importedCount > 0) {
            showStatus(`${importedCount} previous ${importedCount === 1 ? "entry was" : "entries were"} imported to Google Sheets.`);
         } else if (!status.classList.contains("is-error")) {
            showStatus("");
         }
      } catch (error) {
         console.error("Could not load Diary entries from Google Sheets:", error);
         renderEntries();
         showStatus(`Could not load Diary entries: ${error.message}`, true);
      }
   }

   entryList.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest("[data-entry-id]") : null;
      if (target) selectEntry(target.dataset.entryId);
   });

   newButton.addEventListener("click", startNewEntry);

   form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const title = titleInput.value.trim();
      const content = contentInput.value.trim();
      if (!title || !content) {
         showStatus("Add a title and a few thoughts before saving.", true);
         return;
      }

      const now = new Date().toISOString();
      const existing = entries.find((entry) => entry.id === selectedId);
      const entry = {
         id: existing ? existing.id : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
         title,
         content,
         createdAt: existing ? existing.createdAt : now,
         updatedAt: now,
         moodDate: existing ? existing.moodDate : localDateKey(),
      };

      saveButton.disabled = true;
      showStatus("Saving entry to Google Sheets...");
      try {
         const savedEntry = await shell.saveDiaryEntry(entry);
         const index = entries.findIndex((item) => item.id === savedEntry.id);
         if (index >= 0) entries[index] = savedEntry;
         else entries.push(savedEntry);

         dailyMoods = (await shell.loadCloudData()).dailyMoods.slice();
         selectedId = savedEntry.id;
         const mood = moodForEntry(savedEntry);
         const moodText = mood ? ` · Mood that day: ${mood.label}` : " · Mood was not recorded";
         entryDate.textContent = `Last saved ${formatDate(savedEntry.updatedAt)}${moodText}`;
         saveButton.textContent = "save changes ♡";
         deleteButton.hidden = false;
         renderEntries();
         showStatus("Your entry is saved to Google Sheets ♡");
      } catch (error) {
         console.error("Could not save Diary entry:", error);
         showStatus(`Could not save entry: ${error.message}`, true);
      } finally {
         saveButton.disabled = false;
      }
   });

   deleteButton.addEventListener("click", async () => {
      if (!selectedId) return;
      deleteButton.disabled = true;
      showStatus("Deleting entry...");

      try {
         await shell.deleteDiaryEntry(selectedId);
         entries = entries.filter((entry) => entry.id !== selectedId);
         startNewEntry();
         showStatus("Entry deleted from Google Sheets.");
      } catch (error) {
         console.error("Could not delete Diary entry:", error);
         showStatus(`Could not delete entry: ${error.message}`, true);
      } finally {
         deleteButton.disabled = false;
      }
   });

   renderEntries();
   loadEntries();
})();
