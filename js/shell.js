(() => {
   const TRACKS = [
      { title: "M.", artist: "Anıl Emre Daldal", src: "assets/mus/Anıl Emre Daldal - M..mp3" },
      { title: "Magnetic", artist: "ILLIT", src: "assets/mus/Magnetic.mp3" },
      { title: "Super Shy", artist: "NewJeans", src: "assets/mus/NewJeans  - Super Shy.mp3" },
      { title: "NOT CUTE ANYMORE", artist: "ILLIT", src: "assets/mus/NOT CUTE ANYMORE.mp3" },
      { title: "Ditto", artist: "NewJeans", src: "assets/mus/Ditto - NewJeans.mp3" },
      { title: "APT.", artist: "Bruno Mars & Rosé", src: "assets/mus/Apt.mp3" },
   ];

   const STORE_KEY = "naile_shell_player_v1";
   const mount = document.getElementById("page-mount");
   const status = document.getElementById("shell-status");
   if (!mount) {
      console.error("The app shell requires a #page-mount element.");
      return;
   }

   const DAILY_STORE_KEY = "naile_daily_dashboard_v1";
   const MOODS = [
      { face: "😞", label: "Not great", color: "#e8758d" },
      { face: "😕", label: "A little low", color: "#efa35c" },
      { face: "🙂", label: "Doing okay", color: "#e9c85d" },
      { face: "😄", label: "Feeling great", color: "#72bd91" },
   ];

   function localDateKey() {
      const now = new Date();
      const month = String(now.getMonth() + 1).padStart(2, "0");
      const day = String(now.getDate()).padStart(2, "0");
      return `${now.getFullYear()}-${month}-${day}`;
   }

   function emptyDailyState() {
      return { date: localDateKey(), mood: 2, todos: [] };
   }

   let dailyState = emptyDailyState();
   let dailyStateError = "";
   let cloudStateError = "";
   let activePasscode = "";
   let passcodePromptPromise = null;
   let remoteData = null;
   let remoteDataPromise = null;
   let cloudMoodLoaded = false;
   let cloudMoodSyncPromise = null;
   try {
      const stored = localStorage.getItem(DAILY_STORE_KEY);
      if (stored) {
         const parsed = JSON.parse(stored);
         const validTodos = Array.isArray(parsed?.todos) && parsed.todos.every((todo) =>
            todo && typeof todo.id === "string" &&
            typeof todo.text === "string" &&
            typeof todo.done === "boolean"
         );
         if (!parsed || typeof parsed.date !== "string" ||
            !Number.isInteger(parsed.mood) || parsed.mood < 0 || parsed.mood >= MOODS.length ||
            !validTodos) {
            throw new Error("Saved daily dashboard data has an unexpected format.");
         }
         if (parsed.date === localDateKey()) {
            dailyState = parsed;
         } else {
            localStorage.removeItem(DAILY_STORE_KEY);
         }
      }
   } catch (error) {
      console.error("Could not load today's mood and tasks:", error);
      dailyStateError = "Today's mood and tasks could not be loaded from this browser.";
   }

   function saveDailyState() {
      dailyState.date = localDateKey();
      try {
         localStorage.setItem(DAILY_STORE_KEY, JSON.stringify(dailyState));
         dailyStateError = "";
         return true;
      } catch (error) {
         console.error("Could not save today's mood and tasks:", error);
         dailyStateError = "Today's changes could not be saved in this browser.";
         return false;
      }
   }

   const API_URL = "https://script.google.com/macros/s/AKfycbyonvbgpkkZZwritr_dNGljVFFMv7KxLqtL8_cOM-j8gmtCWQssrdH-x23oorjhktnw/exec";
   const authDialog = document.getElementById("api-auth-dialog");
   const authForm = document.getElementById("api-auth-form");
   const authInput = document.getElementById("api-auth-passcode");
   const authMessage = document.getElementById("api-auth-message");

   function requestPasscode(message = "") {
      if (passcodePromptPromise) return passcodePromptPromise;
      if (!authDialog || !authForm || !authInput || !authMessage) {
         return Promise.reject(new Error("The access passcode form is unavailable."));
      }

      passcodePromptPromise = new Promise((resolve, reject) => {
         const cancelButton = authForm.querySelector("[data-auth-cancel]");
         authInput.value = "";
         authMessage.textContent = message || "Your passcode is only used for this browser session.";

         function finish(error, passcode) {
            authForm.removeEventListener("submit", handleSubmit);
            authForm.removeEventListener("click", handleFormClick);
            authDialog.removeEventListener("cancel", handleDialogCancel);
            authDialog.close();
            passcodePromptPromise = null;
            if (error) reject(error);
            else resolve(passcode);
         }

         function handleSubmit(event) {
            event.preventDefault();
            const passcode = authInput.value.trim();
            if (!passcode) {
               authMessage.textContent = "Enter the passcode to continue.";
               authInput.focus();
               return;
            }
            finish(null, passcode);
         }

         function handleFormClick(event) {
            if (event.target.closest("[data-auth-cancel]")) {
               finish(new Error("Passcode entry was cancelled."));
            }
         }

         function handleDialogCancel(event) {
            event.preventDefault();
            finish(new Error("Passcode entry was cancelled."));
         }

         authForm.addEventListener("submit", handleSubmit);
         authForm.addEventListener("click", handleFormClick);
         authDialog.addEventListener("cancel", handleDialogCancel);
         authDialog.showModal();
         authInput.focus();
      });

      return passcodePromptPromise;
   }

   async function apiRequest(payload) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
         if (!activePasscode) {
            activePasscode = await requestPasscode(
               attempt > 0 ? "That passcode didn't work. Try again." : ""
            );
         }

         let response;
         try {
            response = await fetch(API_URL, {
               method: "POST",
               headers: { "Content-Type": "text/plain;charset=UTF-8" },
               body: JSON.stringify({ ...payload, passcode: activePasscode }),
            });
         } catch (error) {
            throw new Error(`Could not connect to the Diary service: ${error.message}`);
         }

         let result;
         try {
            result = await response.json();
         } catch (error) {
            throw new Error(`The Diary service returned an unreadable response: ${error.message}`);
         }

         if (result && result.ok === true) return result;
         if (result && result.error === "Incorrect passcode.") {
            activePasscode = "";
            continue;
         }
         throw new Error(result && result.error ? result.error : "The Diary request failed.");
      }

      throw new Error("The passcode was rejected. Please try again later.");
   }

   function loadCloudData() {
      if (remoteData) return Promise.resolve(remoteData);
      if (remoteDataPromise) return remoteDataPromise;

      remoteDataPromise = apiRequest({ action: "list" })
         .then((result) => {
            if (!Array.isArray(result.diaryEntries) || !Array.isArray(result.dailyMoods)) {
               throw new Error("The Diary service returned data in an unexpected format.");
            }
            remoteData = {
               diaryEntries: result.diaryEntries,
               dailyMoods: result.dailyMoods,
            };
            return remoteData;
         })
         .catch((error) => {
            remoteDataPromise = null;
            throw error;
         });

      return remoteDataPromise;
   }

   async function saveCloudMood(mood) {
      const result = await apiRequest({ action: "saveMood", mood });
      if (remoteData) {
         const index = remoteData.dailyMoods.findIndex((item) => item.date === result.mood.date);
         if (index >= 0) remoteData.dailyMoods[index] = result.mood;
         else remoteData.dailyMoods.push(result.mood);
      }
      return result.mood;
   }

   async function saveCloudDiary(entry) {
      if (entry.moodDate === localDateKey()) {
         await saveCurrentMoodToCloud();
      }
      const result = await apiRequest({ action: "saveDiary", entry });
      if (remoteData) {
         const index = remoteData.diaryEntries.findIndex((item) => item.id === result.entry.id);
         if (index >= 0) remoteData.diaryEntries[index] = result.entry;
         else remoteData.diaryEntries.push(result.entry);
      }
      return result.entry;
   }

   async function deleteCloudDiary(id) {
      await apiRequest({ action: "deleteDiary", id });
      if (remoteData) {
         remoteData.diaryEntries = remoteData.diaryEntries.filter((entry) => entry.id !== id);
      }
   }

   async function saveCurrentMoodToCloud() {
      resetForNewDay();
      const mood = await saveCloudMood({
         date: localDateKey(),
         level: dailyState.mood,
         updatedAt: new Date().toISOString(),
      });
      cloudStateError = "";
      return mood;
   }

   function resetForNewDay() {
      if (dailyState.date === localDateKey()) return false;
      dailyState = emptyDailyState();
      saveDailyState();
      return true;
   }

   let dailyResetTimeout;

   function scheduleDailyReset() {
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      dailyResetTimeout = window.setTimeout(() => {
         dailyState = emptyDailyState();
         saveDailyState();
         renderDailyDashboard();
         showDailyStatus("A new day, a fresh list ♡", Boolean(dailyStateError));
         if (cloudMoodLoaded) {
            saveCurrentMoodToCloud().catch((error) => {
               cloudStateError = `Mood could not be saved to Google Sheets: ${error.message}`;
               console.error("Could not save the new day's mood:", error);
               showDailyStatus("", true);
            });
         }
         scheduleDailyReset();
      }, tomorrow.getTime() - now.getTime());
   }

   function showDailyStatus(message, isError = false) {
      document.querySelectorAll("[data-daily-status]").forEach((el) => {
         el.textContent = cloudStateError || dailyStateError || message;
         el.classList.toggle("is-error", isError || Boolean(cloudStateError) || Boolean(dailyStateError));
      });
   }

   function renderMoodWidgets() {
      const mood = MOODS[dailyState.mood];
      document.querySelectorAll("[data-mood-widget]").forEach((widget) => {
         const range = widget.querySelector("[data-mood-range]");
         const face = widget.querySelector("[data-mood-face]");
         const label = widget.querySelector("[data-mood-label]");
         widget.dataset.moodLevel = String(dailyState.mood);
         widget.style.setProperty("--mood-color", mood.color);
         if (range) range.value = String(dailyState.mood);
         if (face) face.textContent = mood.face;
         if (label) label.textContent = mood.label;
      });
   }

   function renderTodoLists() {
      const remaining = dailyState.todos.filter((todo) => !todo.done).length;
      document.querySelectorAll("[data-todo-count]").forEach((el) => {
         el.textContent = `${remaining} ${remaining === 1 ? "task" : "tasks"} left`;
      });

      document.querySelectorAll("[data-todo-list]").forEach((list) => {
         list.replaceChildren();
         if (dailyState.todos.length === 0) {
            const empty = document.createElement("li");
            empty.className = "todo-empty";
            empty.textContent = "No tasks for today yet.";
            list.append(empty);
            return;
         }

         dailyState.todos.forEach((todo) => {
            const item = document.createElement("li");
            const label = document.createElement("label");
            const checkbox = document.createElement("input");
            const text = document.createElement("span");

            item.className = "todo-item";
            item.classList.toggle("is-done", todo.done);
            checkbox.type = "checkbox";
            checkbox.checked = todo.done;
            checkbox.dataset.todoToggle = todo.id;
            checkbox.setAttribute("aria-label", `Mark ${todo.text} as complete`);
            text.textContent = todo.text;
            label.append(checkbox, text);
            item.append(label);

            if (list.hasAttribute("data-todo-manage")) {
               const remove = document.createElement("button");
               remove.type = "button";
               remove.className = "todo-remove";
               remove.dataset.todoDelete = todo.id;
               remove.setAttribute("aria-label", `Remove ${todo.text}`);
               remove.textContent = "×";
               item.append(remove);
            }
            list.append(item);
         });
      });
   }

   function renderDailyDashboard() {
      resetForNewDay();
      renderMoodWidgets();
      renderTodoLists();

      const todayLabel = new Intl.DateTimeFormat("en-US", {
         weekday: "long",
         month: "long",
         day: "numeric",
      }).format(new Date());
      document.querySelectorAll("[data-today-date]").forEach((el) => {
         el.textContent = todayLabel;
      });
      showDailyStatus("");
   }

   function syncMoodFromCloud() {
      if (cloudMoodLoaded) return Promise.resolve();
      if (cloudMoodSyncPromise) return cloudMoodSyncPromise;

      cloudMoodSyncPromise = (async () => {
         resetForNewDay();
         const data = await loadCloudData();
         const today = localDateKey();
         const savedMood = data.dailyMoods.find((mood) => mood.date === today);

         if (savedMood) {
            const level = Number(savedMood.level);
            if (!Number.isInteger(level) || level < 0 || level >= MOODS.length) {
               throw new Error("Today's saved mood has an invalid level.");
            }
            dailyState.date = today;
            dailyState.mood = level;
            saveDailyState();
         } else {
            await saveCurrentMoodToCloud();
         }

         cloudStateError = "";
         cloudMoodLoaded = true;
         renderDailyDashboard();
      })()
         .catch((error) => {
            cloudStateError = `Mood could not be loaded from Google Sheets: ${error.message}`;
            console.error("Could not sync today's mood:", error);
            showDailyStatus("", true);
         })
         .finally(() => {
            cloudMoodSyncPromise = null;
         });

      return cloudMoodSyncPromise;
   }

   scheduleDailyReset();

   function readState() {
      try {
         return JSON.parse(localStorage.getItem(STORE_KEY)) || { index: 0, volume: 0.8 };
      } catch {
         return { index: 0, volume: 0.8 };
      }
   }

   function writeState(patch) {
      const next = { ...readState(), ...patch };
      localStorage.setItem(STORE_KEY, JSON.stringify(next));
      return next;
   }

   const saved = readState();
   let trackIndex =
      typeof saved.index === "number" && saved.index >= 0 && saved.index < TRACKS.length
         ? saved.index
         : 0;

   const audio = new Audio();
   audio.preload = "metadata";
   audio.volume = typeof saved.volume === "number" ? saved.volume : 0.8;

   const loadedStyles = new Set(
      Array.from(document.querySelectorAll('link[rel="stylesheet"]'), (link) => link.href)
   );

   function updatePanel() {
      const t = TRACKS[trackIndex];
      const icon = audio.paused ? "▶" : "❚❚";

      // Update the persistent player when its controls are present.
      const spTitle = document.getElementById("sp-title");
      const spArtist = document.getElementById("sp-artist");
      const spToggle = document.getElementById("sp-toggle");
      if (spTitle) spTitle.textContent = `♪ ${t.title}`;
      if (spArtist) spArtist.textContent = t.artist;
      if (spToggle) spToggle.textContent = icon;

      // Keep each page's player panel in sync.
      document.querySelectorAll("[data-player-title]").forEach((el) => {
         el.textContent = `♪ ${t.title}`;
      });
      document.querySelectorAll("[data-player-artist]").forEach((el) => {
         el.textContent = t.artist;
      });
      document.querySelectorAll("[data-player-toggle]").forEach((el) => {
         el.textContent = icon;
      });
   }

   function showPlaybackError(error) {
      if (error?.name === "AbortError") return;
      console.error("Audio playback failed:", error);
      document.querySelectorAll("[data-player-artist], #now-artist").forEach((el) => {
         el.textContent = "Could not play this track. Check the audio file and try again.";
      });
   }

   function playTrack(idx, autoplay = true) {
      trackIndex = (idx + TRACKS.length) % TRACKS.length;
      writeState({ index: trackIndex });
      audio.src = encodeURI(TRACKS[trackIndex].src);
      updatePanel();
      if (autoplay) {
         audio.play().catch(showPlaybackError);
      }
   }

   function togglePlay() {
      if (!audio.src) {
         playTrack(trackIndex, true);
         return;
      }
      if (audio.paused) {
         audio.play().catch(showPlaybackError);
      } else {
         audio.pause();
      }
   }

   function setVolume(val) {
      const clamped = Math.max(0, Math.min(1, Number(val)));
      if (Number.isNaN(clamped)) return;
      audio.volume = clamped;
      writeState({ volume: clamped });
   }

   let pageRequest = 0;

   document.addEventListener("input", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement) || !target.matches("[data-mood-range]")) return;

      resetForNewDay();
      dailyState.mood = Math.max(0, Math.min(MOODS.length - 1, Number(target.value)));
      saveDailyState();
      renderMoodWidgets();
      showDailyStatus(dailyStateError ? "" : "Mood updated for today ♡", Boolean(dailyStateError));
   });

   document.addEventListener("change", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement)) return;

      if (target.matches("[data-mood-range]")) {
         saveCurrentMoodToCloud()
            .then(() => showDailyStatus("Mood saved to Google Sheets ♡"))
            .catch((error) => {
               cloudStateError = `Mood could not be saved to Google Sheets: ${error.message}`;
               console.error("Could not save today's mood:", error);
               showDailyStatus("", true);
            });
         return;
      }

      if (!target.matches("[data-todo-toggle]")) return;

      const dayChanged = resetForNewDay();
      const todo = dailyState.todos.find((item) => item.id === target.dataset.todoToggle);
      if (!todo) {
         if (dayChanged) renderDailyDashboard();
         return;
      }
      todo.done = target.checked;
      saveDailyState();
      renderDailyDashboard();
   });

   document.addEventListener("submit", (e) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement) || !form.matches("[data-todo-form]")) return;

      e.preventDefault();
      resetForNewDay();
      const input = form.querySelector("[name='task']");
      if (!(input instanceof HTMLInputElement)) {
         console.error("The task form is missing its task input.");
         showDailyStatus("The task could not be added.", true);
         return;
      }
      const text = input.value.trim();
      if (!text) {
         showDailyStatus("Write a task before adding it.", true);
         return;
      }

      dailyState.todos.push({
         id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
         text,
         done: false,
      });
      saveDailyState();
      form.reset();
      renderDailyDashboard();
      showDailyStatus(dailyStateError ? "" : "Task added to today's list ♡", Boolean(dailyStateError));
      input.focus();
   });

   document.addEventListener("click", (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;

      const deleteButton = target.closest("[data-todo-delete]");
      if (deleteButton) {
         resetForNewDay();
         dailyState.todos = dailyState.todos.filter((todo) => todo.id !== deleteButton.dataset.todoDelete);
         saveDailyState();
         renderDailyDashboard();
         showDailyStatus(dailyStateError ? "" : "Task removed from today's list.", Boolean(dailyStateError));
         return;
      }

      const clearCompletedButton = target.closest("[data-clear-completed]");
      if (clearCompletedButton) {
         resetForNewDay();
         dailyState.todos = dailyState.todos.filter((todo) => !todo.done);
         saveDailyState();
         renderDailyDashboard();
         showDailyStatus(dailyStateError ? "" : "Completed tasks cleared.", Boolean(dailyStateError));
         return;
      }

      if (target.closest("[data-player-prev]")) {
         e.preventDefault();
         playTrack(trackIndex - 1, true);
         return;
      }
      if (target.closest("[data-player-next]")) {
         e.preventDefault();
         playTrack(trackIndex + 1, true);
         return;
      }
      if (target.closest("[data-player-toggle]")) {
         e.preventDefault();
         togglePlay();
         return;
      }

      const trackEl = target.closest("[data-track-index]");
      if (trackEl) {
         e.preventDefault();
         const i = Number(trackEl.getAttribute("data-track-index"));
         if (!Number.isNaN(i)) playTrack(i, true);
         return;
      }

      const link = target.closest("a[href]");
      if (!link || link.target || link.hasAttribute("download")) return;

      const href = link.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;

      const destination = new URL(link.href, location.href);
      if (destination.origin !== location.origin || !destination.pathname.endsWith(".html")) return;

      e.preventDefault();
      loadPage(`${destination.pathname}${destination.search}${destination.hash}`, true);
   });

   audio.addEventListener("play", updatePanel);
   audio.addEventListener("pause", updatePanel);
   audio.addEventListener("ended", () => playTrack(trackIndex + 1, true));
   audio.addEventListener("error", () => {
      const t = TRACKS[trackIndex];
      document.querySelectorAll("[data-player-artist], #now-artist").forEach((el) => {
         el.textContent = `Audio file could not be loaded: ${t.src}`;
      });
   });

   function ensureStyle(href) {
      if (!href) return;
      const url = new URL(href, document.baseURI).href;
      if (loadedStyles.has(url)) return;
      loadedStyles.add(url);
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = url;
      document.head.appendChild(link);
   }

   function runInlineScripts(container) {
      const scripts = Array.from(container.querySelectorAll("script"));
      for (const oldScript of scripts) {
         const s = document.createElement("script");
         if (oldScript.src) {
            if (new URL(oldScript.src, location.href).pathname.endsWith("/shell.js")) {
               oldScript.remove();
               continue;
            }
            s.src = oldScript.src;
         } else {
            s.textContent = oldScript.textContent;
         }
         oldScript.replaceWith(s);
      }
   }

   function syncActiveNav(cleanPage) {
      mount.querySelectorAll(".nav-tabs .tab-btn").forEach((btn) => {
         const href = btn.getAttribute("href");
         const path = href ? new URL(href, location.href).pathname : "";
         const isCurrentPage = Boolean(href) && path === cleanPage && !new URL(href, location.href).hash;
         btn.classList.toggle("active", isCurrentPage);
      });
   }

   async function loadPage(page, push = true) {
      const requestId = ++pageRequest;
      try {
         const destination = new URL(page || "home.html", location.href);
         if (destination.origin !== location.origin) {
            throw new Error(`Cannot load a page from another origin: ${destination.href}`);
         }

         const cleanPage = destination.pathname;
         const res = await fetch(cleanPage, { cache: "no-store" });
         if (!res.ok) {
            throw new Error(`Page request failed (${res.status}): ${cleanPage}`);
         }
         if (requestId !== pageRequest) return;

         const html = await res.text();
         if (requestId !== pageRequest) return;

         const doc = new DOMParser().parseFromString(html, "text/html");

         doc.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
            ensureStyle(l.getAttribute("href"));
         });

         const bodyClone = doc.body.cloneNode(true);
         window.dispatchEvent(new Event("naile:pagehide"));

         mount.innerHTML = "";
         while (bodyClone.firstChild) {
            mount.appendChild(bodyClone.firstChild);
         }

         syncActiveNav(cleanPage);
         runInlineScripts(mount);
         updatePanel();
         renderDailyDashboard();
         if (mount.querySelector("[data-mood-widget]")) {
            syncMoodFromCloud();
         }
         document.title = doc.title || "phoning — naile's little world";

         if (push) {
            const url = new URL(location.href);
            const route = `${cleanPage}${destination.search}${destination.hash}`;
            url.searchParams.set("page", route);
            history.pushState({ page: route }, "", url);
         }
         if (destination.hash) {
            const id = decodeURIComponent(destination.hash.slice(1));
            document.getElementById(id)?.scrollIntoView();
         } else {
            window.scrollTo({ top: 0, behavior: "auto" });
         }
         if (status) {
            status.hidden = true;
            status.textContent = "";
         }
      } catch (error) {
         if (requestId !== pageRequest) return;
         console.error("Page navigation failed:", error);
         if (status) {
            status.hidden = false;
            status.textContent = "This page could not be loaded. Please try again.";
         }
      }
   }

   window.addEventListener("popstate", (e) => {
      const p = e.state?.page || new URLSearchParams(location.search).get("page") || "home.html";
      loadPage(p, false);
   });

   // Load the initial page.
   audio.src = encodeURI(TRACKS[trackIndex].src);
   updatePanel();

   const startPage = new URLSearchParams(location.search).get("page") || "home.html";
   loadPage(startPage, false);

   window.NAILE_SHELL = {
      TRACKS,
      audio,
      playTrack,
      togglePlay,
      setVolume,
      loadPage,
      loadCloudData,
      saveDiaryEntry: saveCloudDiary,
      deleteDiaryEntry: deleteCloudDiary,
      getIndex: () => trackIndex,
   };
})();