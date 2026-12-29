// ===== Simple Polling App - Frontend (plain JavaScript) =====

const MAX_OPTIONS = 5;
const MIN_OPTIONS = 2;
const REFRESH_MS = 3000; // how often results refresh ("live results")

// Each browser gets a random id so the server can allow one vote per poll.
let voterId = localStorage.getItem("voterId");
if (!voterId) {
  voterId = "v-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  localStorage.setItem("voterId", voterId);
}

const form = document.getElementById("pollForm");
const questionInput = document.getElementById("question");
const optionList = document.getElementById("optionList");
const addOptionBtn = document.getElementById("addOption");
const formError = document.getElementById("formError");
const pollContainer = document.getElementById("pollContainer");
const pollCount = document.getElementById("pollCount");

// Remember which choice is selected on each poll so a refresh does not reset it.
const selectedChoice = {};
// Polls where the user chose "View results" without voting.
const showResults = {};

// ---------- Talk to the server ----------
async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

// ---------- Create-poll form ----------
function addOptionRow(value = "") {
  if (optionList.children.length >= MAX_OPTIONS) return;
  const row = document.createElement("div");
  row.className = "option-row";

  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = 80;
  input.value = value;
  input.placeholder = "Option " + (optionList.children.length + 1);

  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => {
    if (optionList.children.length > MIN_OPTIONS) {
      row.remove();
      updateOptionUI();
    }
  });

  row.append(input, remove);
  optionList.appendChild(row);
  updateOptionUI();
}

function updateOptionUI() {
  const rows = [...optionList.children];
  rows.forEach((row, i) => {
    row.querySelector("input").placeholder = "Option " + (i + 1);
    row.querySelector("button").disabled = rows.length <= MIN_OPTIONS;
  });
  addOptionBtn.disabled = rows.length >= MAX_OPTIONS;
}

addOptionBtn.addEventListener("click", () => addOptionRow());

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  formError.textContent = "";

  const question = questionInput.value.trim();
  const options = [...optionList.querySelectorAll("input")].map((i) => i.value.trim());

  try {
    await api("/api/polls", {
      method: "POST",
      body: JSON.stringify({ question, options }),
    });
    form.reset();
    optionList.innerHTML = "";
    addOptionRow();
    addOptionRow();
    loadPolls();
  } catch (err) {
    formError.textContent = err.message;
  }
});

// ---------- Show polls ----------
function formatDate(iso) {
  return new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function votesText(n) {
  return n + (n === 1 ? " vote" : " votes");
}

function buildPoll(poll) {
  const card = document.createElement("article");
  card.className = "poll";
  card.dataset.id = poll.id;

  // Header: question + delete button
  const head = document.createElement("div");
  head.className = "poll-head";
  const title = document.createElement("h3");
  title.textContent = poll.question;
  const del = document.createElement("button");
  del.className = "danger";
  del.textContent = "Delete";
  del.addEventListener("click", () => deletePoll(poll.id));
  head.append(title, del);

  const meta = document.createElement("div");
  meta.className = "meta";
  meta.textContent = votesText(poll.totalVotes) + " | " + formatDate(poll.createdAt);

  card.append(head, meta);

  if (poll.hasVoted || showResults[poll.id]) {
    // Already voted (or chose to peek): show result bars
    const top = Math.max(...poll.options.map((o) => o.votes));
    poll.options.forEach((o) => {
      const result = document.createElement("div");
      result.className = "result" + (o.votes === top && top > 0 ? " leader" : "");
      result.innerHTML =
        '<div class="result-top"><span></span><span></span></div>' +
        '<div class="bar"><div class="bar-fill"></div></div>';
      result.querySelector("span:first-child").textContent = o.text;
      result.querySelector("span:last-child").textContent = o.percent + "% (" + o.votes + ")";
      result.querySelector(".bar-fill").style.width = o.percent + "%";
      card.appendChild(result);
    });
    const note = document.createElement("p");
    note.className = "voted-note";
    note.textContent = poll.hasVoted
      ? "Thanks for voting. Results update automatically."
      : "You are viewing results without voting.";
    card.appendChild(note);
    if (!poll.hasVoted) {
      const back = document.createElement("button");
      back.className = "ghost";
      back.textContent = "Back to voting";
      back.addEventListener("click", () => { showResults[poll.id] = false; loadPolls(); });
      card.appendChild(back);
    }
  } else {
    // Not voted yet: show choices + vote button
    poll.options.forEach((o) => {
      const label = document.createElement("label");
      label.className = "choice";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "choice-" + poll.id;
      radio.value = o.id;
      radio.checked = selectedChoice[poll.id] === o.id;
      radio.addEventListener("change", () => (selectedChoice[poll.id] = o.id));
      const text = document.createElement("span");
      text.textContent = o.text;
      label.append(radio, text);
      card.appendChild(label);
    });

    const error = document.createElement("p");
    error.className = "error";
    const voteBtn = document.createElement("button");
    voteBtn.className = "primary";
    voteBtn.textContent = "Vote";
    voteBtn.addEventListener("click", () => vote(poll.id, error));
    const peekBtn = document.createElement("button");
    peekBtn.className = "ghost";
    peekBtn.textContent = "View results";
    peekBtn.addEventListener("click", () => { showResults[poll.id] = true; loadPolls(); });
    card.append(error, voteBtn, peekBtn);
  }
  return card;
}

function renderPolls(polls) {
  pollCount.textContent = polls.length ? "(" + polls.length + ")" : "";
  pollContainer.innerHTML = "";
  if (polls.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No polls yet. Create the first one on the left.";
    pollContainer.appendChild(empty);
    return;
  }
  polls.forEach((p) => pollContainer.appendChild(buildPoll(p)));
}

async function loadPolls() {
  try {
    const polls = await api("/api/polls?voterId=" + encodeURIComponent(voterId));
    renderPolls(polls);
  } catch (err) {
    pollContainer.textContent = "Could not load polls: " + err.message;
  }
}

// ---------- Vote and delete ----------
async function vote(pollId, errorEl) {
  const optionId = selectedChoice[pollId];
  if (optionId === undefined) {
    errorEl.textContent = "Choose an option first.";
    return;
  }
  try {
    await api("/api/polls/" + pollId + "/vote", {
      method: "POST",
      body: JSON.stringify({ optionId, voterId }),
    });
    loadPolls();
  } catch (err) {
    errorEl.textContent = err.message;
    loadPolls();
  }
}

async function deletePoll(pollId) {
  if (!confirm("Delete this poll? This cannot be undone.")) return;
  try {
    await api("/api/polls/" + pollId, { method: "DELETE" });
    loadPolls();
  } catch (err) {
    alert(err.message);
  }
}

// ---------- Start ----------
addOptionRow();
addOptionRow();
loadPolls();
setInterval(() => {
  // Do not refresh while the user is typing, so nothing gets wiped.
  if (document.activeElement && document.activeElement.tagName === "INPUT" &&
      document.activeElement.type === "text") return;
  loadPolls();
}, REFRESH_MS);
