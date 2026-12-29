// ===== Simple Polling App - Backend (Node.js + Express.js) =====
const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "polls.json");

// ---------- Middleware ----------
app.use(express.json());                                   // read JSON sent by the browser
app.use(express.static(path.join(__dirname, "public")));   // serve the HTML, CSS and JS files

// ---------- "Database": polls kept in memory and saved to a JSON file ----------
let polls = [];

function loadPolls() {
  try {
    polls = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch (err) {
    polls = []; // no file yet, start empty
  }
}

function savePolls() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(polls, null, 2));
}

loadPolls();

// ---------- Helpers ----------
// Send a poll to the browser WITHOUT the private list of voter ids.
function publicPoll(poll, voterId) {
  const totalVotes = poll.options.reduce((sum, o) => sum + o.votes, 0);
  return {
    id: poll.id,
    question: poll.question,
    createdAt: poll.createdAt,
    totalVotes,
    options: poll.options.map((o) => ({
      id: o.id,
      text: o.text,
      votes: o.votes,
      percent: totalVotes === 0 ? 0 : Math.round((o.votes / totalVotes) * 100),
    })),
    hasVoted: voterId ? poll.voters.includes(voterId) : false,
  };
}

function findPoll(req, res) {
  const poll = polls.find((p) => p.id === req.params.id);
  if (!poll) {
    res.status(404).json({ error: "Poll not found." });
    return null;
  }
  return poll;
}

// ---------- API routes ----------

// GET /api/polls  -> list all polls (newest first)
app.get("/api/polls", (req, res) => {
  const voterId = req.query.voterId;
  const list = [...polls].reverse().map((p) => publicPoll(p, voterId));
  res.json(list);
});

// POST /api/polls  -> create a new poll
app.post("/api/polls", (req, res) => {
  const question = String(req.body.question || "").trim();
  const options = (Array.isArray(req.body.options) ? req.body.options : [])
    .map((o) => String(o).trim())
    .filter((o) => o.length > 0);

  if (question.length < 3 || question.length > 150) {
    return res.status(400).json({ error: "Question must be 3 to 150 characters." });
  }
  if (options.length < 2 || options.length > 5) {
    return res.status(400).json({ error: "Add between 2 and 5 options." });
  }
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) {
    return res.status(400).json({ error: "Options must be different from each other." });
  }
  if (options.some((o) => o.length > 80)) {
    return res.status(400).json({ error: "Each option can be at most 80 characters." });
  }

  const poll = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    question,
    createdAt: new Date().toISOString(),
    options: options.map((text, i) => ({ id: i, text, votes: 0 })),
    voters: [],
  };
  polls.push(poll);
  savePolls();
  res.status(201).json(publicPoll(poll, null));
});

// GET /api/polls/:id  -> one poll with its results
app.get("/api/polls/:id", (req, res) => {
  const poll = findPoll(req, res);
  if (poll) res.json(publicPoll(poll, req.query.voterId));
});

// POST /api/polls/:id/vote  -> add one vote
app.post("/api/polls/:id/vote", (req, res) => {
  const poll = findPoll(req, res);
  if (!poll) return;

  const { optionId, voterId } = req.body;
  if (!voterId) return res.status(400).json({ error: "Missing voter id." });
  if (poll.voters.includes(voterId)) {
    return res.status(409).json({ error: "You have already voted on this poll." });
  }
  const option = poll.options.find((o) => o.id === optionId);
  if (!option) return res.status(400).json({ error: "Choose a valid option." });

  option.votes += 1;
  poll.voters.push(voterId);
  savePolls();
  res.json(publicPoll(poll, voterId));
});

// DELETE /api/polls/:id  -> remove a poll
app.delete("/api/polls/:id", (req, res) => {
  const index = polls.findIndex((p) => p.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Poll not found." });
  polls.splice(index, 1);
  savePolls();
  res.json({ message: "Poll deleted." });
});

// ---------- Start the server ----------
app.listen(PORT, () => {
  console.log(`Polling app running at http://localhost:${PORT}`);
});
