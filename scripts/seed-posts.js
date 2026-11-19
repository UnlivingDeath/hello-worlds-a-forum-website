require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const { normalizeTag } = require('../utils/tag-taxonomy');

const SEED_USERS = [
  'daniel_chen',
  'maya_patel',
  'liam_oconnor',
  'sophia_kim',
  'noah_martinez',
  'emily_brooks',
  'alex_rivera',
  'hannah_williams',
];

const hoursAgo = (h) => new Date(Date.now() - h * 60 * 60 * 1000);

const SEED_POSTS = [
  {
    title: 'Accessible HTML5 Contact Form with Native Validation',
    postType: 'discussion',
    author: 'maya_patel',
    tags: ['html'],
    hoursAgo: 96,
    upvoters: ['daniel_chen', 'sophia_kim', 'emily_brooks', 'alex_rivera'],
    body: `Here is a clean, accessible HTML5 form pattern that works without any JavaScript framework. Pairing explicit \`<label for="...">\` elements with \`fieldset\`, \`legend\`, and \`aria-describedby\` makes screen-reader navigation much smoother.

\`\`\`html
<form action="/contact" method="post">
  <fieldset>
    <legend>Contact Support</legend>

    <div>
      <label for="full-name">Full name</label>
      <input id="full-name" name="name" type="text" required minlength="2" autocomplete="name" />
    </div>

    <div>
      <label for="email">Email address</label>
      <input id="email" name="email" type="email" required autocomplete="email" aria-describedby="email-help" />
      <small id="email-help">We will only use this to reply to your message.</small>
    </div>

    <div>
      <label for="topic">Topic</label>
      <select id="topic" name="topic" required>
        <option value="">Choose a topic...</option>
        <option value="bug">Bug report</option>
        <option value="feature">Feature request</option>
      </select>
    </div>

    <button type="submit">Send message</button>
  </fieldset>
</form>
\`\`\`

What attributes or patterns do you usually add on top of native HTML validation?`,
    comments: [
      {
        author: 'sophia_kim',
        hoursAgo: 92,
        body: `Adding \`novalidate\` on the \`<form>\` and pairing it with the Constraint Validation API (\`input.checkValidity()\` + \`aria-invalid="true"\`) is a great second step if you want consistent custom error styling across browsers while keeping semantic HTML attributes.`,
      },
      {
        author: 'liam_oconnor',
        hoursAgo: 88,
        body: `Also worth noting: for numeric codes like OTPs or postal codes, \`inputmode="numeric"\` with \`pattern="[0-9]*"\` gives mobile users a number pad without the annoying spinner arrows from \`type="number"\`.`,
      },
    ],
  },
  {
    title: 'Responsive Card Grid in CSS: Grid auto-fit vs Flexbox',
    postType: 'discussion',
    author: 'sophia_kim',
    tags: ['css'],
    hoursAgo: 84,
    upvoters: ['maya_patel', 'daniel_chen', 'noah_martinez', 'hannah_williams', 'alex_rivera'],
    body: `If you want a responsive card layout without writing media queries for every breakpoint, CSS Grid's \`auto-fit\` + \`minmax()\` is hard to beat:

\`\`\`css
.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
  gap: 1.25rem;
}

.card {
  display: flex;
  flex-direction: column;
  padding: 1.25rem;
  border: 1px solid #e2e8f0;
  border-radius: 0.75rem;
}
\`\`\`

Notice \`min(260px, 100%)\` inside \`minmax()\`—that prevents horizontal overflow on narrow mobile screens (< 260px container width).

When do you still reach for Flexbox (\`flex-wrap: wrap\`) instead of Grid?`,
    comments: [
      {
        author: 'emily_brooks',
        hoursAgo: 80,
        body: `I use Flexbox when items have natural intrinsic widths (like tag pills or nav buttons) and I want them to wrap organically, whereas Grid is much better when every card should align to uniform column tracks.`,
      },
      {
        author: 'daniel_chen',
        hoursAgo: 76,
        body: `Another option for cards that adapt to their parent sidebar vs main column is CSS Container Queries (\`container-type: inline-size\` and \`@container (min-width: 420px)\`), which decouples card internals from viewport width.`,
      },
    ],
  },
  {
    title: 'Quick tip: use z-index: 99999 and !important to fix overlapping modals',
    postType: 'discussion',
    author: 'noah_martinez',
    tags: ['css'],
    hoursAgo: 72,
    upvoters: [],
    body: `Whenever a dropdown or modal gets stuck behind another element on the page, I just slap a huge \`z-index\` and \`!important\` on it so it always wins:

\`\`\`css
.modal {
  position: fixed !important;
  z-index: 99999 !important;
  top: 0;
  left: 0;
}
\`\`\`

Is there any downside to doing this globally across a project?`,
    comments: [
      {
        author: 'alex_rivera',
        hoursAgo: 70,
        body: `Careful—this is actually an anti-pattern! \`z-index\` only compares elements within the **same stacking context**. If a parent container has \`transform\`, \`opacity < 1\`, or \`position: relative; z-index: 1\`, even \`z-index: 99999 !important\` on a child will stay trapped behind elements outside that parent.`,
      },
      {
        author: 'sophia_kim',
        hoursAgo: 68,
        body: `Agreed. A cleaner fix is:
1. Keep modals near \`<body>\` (or use the native \`<dialog>\` element with \`showModal()\`, which renders in the browser's Top Layer above all z-indexes).
2. Use \`isolation: isolate\` on components to contain their internal z-index layers, and define a small token scale (\`--z-dropdown: 10; --z-modal: 30;\`) instead of \`99999\` and \`!important\`.`,
      },
    ],
  },
  {
    title: 'Why does my forEach with async/await finish before the API calls?',
    postType: 'question',
    questionState: 'solved',
    author: 'hannah_williams',
    tags: ['javascript'],
    hoursAgo: 64,
    upvoters: ['daniel_chen', 'liam_oconnor', 'maya_patel'],
    body: `I wrote this helper to fetch user profiles one by one, but \`console.log('Done!')\` always runs before any of the fetches finish:

\`\`\`javascript
async function loadProfiles(ids) {
  const results = [];
  ids.forEach(async (id) => {
    const res = await fetch(\`/api/users/\${id}\`);
    const data = await res.json();
    results.push(data);
  });
  console.log('Done!', results); // logs []
  return results;
}
\`\`\`

What am I doing wrong here?`,
    comments: [
      {
        author: 'daniel_chen',
        hoursAgo: 62,
        body: `\`Array.prototype.forEach\` does not await async callbacks—it invokes the callback and ignores the returned Promise, so \`loadProfiles\` finishes synchronously before any \`fetch\` resolves.

If you want **sequential** requests, use \`for...of\`:
\`\`\`javascript
for (const id of ids) {
  const res = await fetch(\`/api/users/\${id}\`);
  if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
  results.push(await res.json());
}
\`\`\``,
      },
      {
        author: 'liam_oconnor',
        hoursAgo: 60,
        body: `And if the requests are independent and can run **in parallel**, \`Promise.all\` with \`.map()\` is much faster:
\`\`\`javascript
const results = await Promise.all(
  ids.map(async (id) => {
    const res = await fetch(\`/api/users/\${id}\`);
    if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
    return res.json();
  })
);
\`\`\``,
      },
    ],
  },
  {
    title: 'Fetching JSON in JavaScript with Timeouts and Error Handling',
    postType: 'discussion',
    author: 'daniel_chen',
    tags: ['javascript'],
    hoursAgo: 54,
    upvoters: ['maya_patel', 'sophia_kim', 'alex_rivera', 'liam_oconnor'],
    body: `A common \`fetch\` pitfall in JavaScript is forgetting that \`fetch()\` only rejects on network failures—not on HTTP 404 or 500 responses—and that it has no default timeout.

Here is a reusable wrapper using \`AbortController\`:

\`\`\`javascript
async function fetchJson(url, { timeoutMs = 5000, ...options } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      throw new Error(\`Request failed with status \${response.status}\`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
\`\`\`

Always clear the timer in \`finally\` so you don't leak timers on fast responses.`,
    comments: [
      {
        author: 'alex_rivera',
        hoursAgo: 50,
        body: `In modern Node (18+) and current browsers, you can simplify this with \`AbortSignal.timeout(timeoutMs)\`:
\`\`\`javascript
const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
\`\`\`
If you also need to support caller-provided abort signals, \`AbortSignal.any([userSignal, AbortSignal.timeout(5000)])\` combines both cleanly.`,
      },
    ],
  },
  {
    title: 'Python Mutable Default Argument Bug: def add_tag(tag, tags=[])',
    postType: 'question',
    questionState: 'solved',
    author: 'emily_brooks',
    tags: ['python'],
    hoursAgo: 48,
    upvoters: ['daniel_chen', 'noah_martinez', 'maya_patel', 'hannah_williams'],
    body: `I'm seeing a strange bug in Python where calling a function without the second argument keeps appending to the list from earlier calls:

\`\`\`python
def add_tag(tag, tags=[]):
    tags.append(tag)
    return tags

print(add_tag("python"))  # ['python']
print(add_tag("web"))     # ['python', 'web'] -- expected ['web']!
\`\`\`

Why isn't \`tags\` reset to \`[]\` on every call?`,
    comments: [
      {
        author: 'alex_rivera',
        hoursAgo: 46,
        body: `In Python, default argument values are evaluated **once** when the \`def\` statement is executed, not each time the function is called. So every call without \`tags\` shares the exact same list object.

The standard fix is to default to \`None\` and create a fresh list inside the function:
\`\`\`python
def add_tag(tag, tags=None):
    if tags is None:
        tags = []
    tags.append(tag)
    return tags
\`\`\``,
      },
      {
        author: 'maya_patel',
        hoursAgo: 44,
        body: `Same rule applies to \`dict\` or \`set\` defaults—and in dataclasses, use \`field(default_factory=list)\` instead of \`tags: list = []\` (which Python's \`@dataclass\` actually rejects with a \`ValueError\`).`,
      },
    ],
  },
  {
    title: 'Python File Processing: pathlib, List Comprehensions, and Generators',
    postType: 'discussion',
    author: 'alex_rivera',
    tags: ['python'],
    hoursAgo: 38,
    upvoters: ['emily_brooks', 'daniel_chen', 'liam_oconnor'],
    body: `When reading JSON or log files in Python, \`pathlib.Path\` makes path handling cross-platform and readable. Here are two ways to filter records from a JSON file:

\`\`\`python
import json
from pathlib import Path

data_path = Path(__file__).parent / "events.json"
events = json.loads(data_path.read_text(encoding="utf-8"))

# Method 1: List comprehension (eager, good when you need len() or reuse)
error_messages = [
    e["message"]
    for e in events
    if e.get("level") == "ERROR"
]
\`\`\`

For huge files (like multi-GB NDJSON logs), loading the whole file with \`read_text\` can exhaust RAM—how do you usually stream them?`,
    comments: [
      {
        author: 'liam_oconnor',
        hoursAgo: 34,
        body: `For line-delimited JSON (NDJSON), use a **generator expression** over an open file handle so only one line is in memory at a time:
\`\`\`python
with data_path.open(encoding="utf-8") as f:
    errors = (json.loads(line) for line in f if '"ERROR"' in line)
    for err in errors:
        process(err)
\`\`\``,
      },
      {
        author: 'emily_brooks',
        hoursAgo: 30,
        body: `If you're also counting occurrences (e.g., errors by status code), \`collections.Counter\` is much cleaner than manually maintaining a dictionary:
\`\`\`python
from collections import Counter
counts = Counter(e.get("status") for e in events if e.get("level") == "ERROR")
\`\`\``,
      },
    ],
  },
  {
    title: 'Is building SQL queries with template strings safe if I strip quotes?',
    postType: 'question',
    questionState: 'solved',
    author: 'noah_martinez',
    tags: ['sql', 'javascript'],
    hoursAgo: 28,
    upvoters: ['daniel_chen', 'alex_rivera', 'sophia_kim'],
    body: `I saw this snippet in an older codebase and wondered if stripping single quotes is enough to prevent SQL injection:

\`\`\`javascript
const safeEmail = req.body.email.replace(/'/g, '');
const sql = \`SELECT id, username FROM users WHERE email = '\${safeEmail}'\`;
db.query(sql);
\`\`\`

Is this safe, or can it still be exploited?`,
    comments: [
      {
        author: 'liam_oconnor',
        hoursAgo: 26,
        body: `No—manual string sanitization is **not safe** and breaks legitimate emails (like \`o'connor@example.com\`). Attackers can also exploit backslash escaping, encoding mismatches, or numeric/unquoted contexts.

Always use **parameterized queries** (prepared statements) so the database treats user input strictly as data, never executable SQL:
\`\`\`javascript
const sql = 'SELECT id, username FROM users WHERE email = $1';
await db.query(sql, [req.body.email]); // PostgreSQL (pg)
\`\`\`
In MySQL (\`mysql2\`) or SQLite, use \`?\` placeholders instead of \`$1\`.`,
      },
    ],
  },
  {
    title: 'SQL Window Functions vs Subqueries for Top-N Per Group',
    postType: 'discussion',
    author: 'liam_oconnor',
    tags: ['sql'],
    hoursAgo: 20,
    upvoters: ['daniel_chen', 'maya_patel', 'alex_rivera'],
    body: `A classic SQL problem is finding the top 3 highest-scoring posts per tag or category. Instead of correlated subqueries, a CTE with \`ROW_NUMBER()\` is clean and easy to read:

\`\`\`sql
WITH ranked_posts AS (
  SELECT
    id,
    title,
    category,
    score,
    ROW_NUMBER() OVER (
      PARTITION BY category
      ORDER BY score DESC, created_at DESC
    ) AS rn
  FROM posts
)
SELECT id, title, category, score
FROM ranked_posts
WHERE rn <= 3;
\`\`\`

What about ties in \`score\`?`,
    comments: [
      {
        author: 'hannah_williams',
        hoursAgo: 18,
        body: `If you want tied scores to share the same rank, swap \`ROW_NUMBER()\` for \`DENSE_RANK()\` (no gaps: 1, 2, 2, 3) or \`RANK()\` (gaps: 1, 2, 2, 4). Note that \`DENSE_RANK() <= 3\` can return more than 3 rows per category when there are ties.`,
      },
    ],
  },
  {
    title: 'TypeScript Discriminated Unions for Safe API State Handling',
    postType: 'discussion',
    author: 'daniel_chen',
    tags: ['typescript'],
    hoursAgo: 14,
    upvoters: ['sophia_kim', 'emily_brooks'],
    body: `Instead of modeling async UI state with multiple booleans (\`isLoading\`, \`isError\`, \`data\`) that can enter impossible combinations, a **discriminated union** makes invalid states unrepresentable:

\`\`\`typescript
type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; message: string };

function renderStatus(state: AsyncState<string[]>): string {
  switch (state.status) {
    case 'idle':
      return 'Ready';
    case 'loading':
      return 'Loading...';
    case 'success':
      return \`Loaded \${state.data.length} items\`;
    case 'error':
      return \`Error: \${state.message}\`;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}
\`\`\`

If you add a new status variant later, TypeScript immediately flags the \`never\` assignment at compile time.`,
    comments: [
      {
        author: 'alex_rivera',
        hoursAgo: 11,
        body: `Tip: at runtime boundaries (like \`fetch().then(r => r.json())\`), TypeScript types are erased—pair this with a schema validator like Zod or Valibot so malformed API payloads don't slip into \`status: 'success'\`.`,
      },
    ],
  },
  {
    title: 'Safe Bash Script Boilerplate: set -euo pipefail and Quoting',
    postType: 'discussion',
    author: 'alex_rivera',
    tags: ['bash'],
    hoursAgo: 8,
    upvoters: ['liam_oconnor', 'noah_martinez'],
    body: `By default, Bash keeps running after a command fails and expands uninitialized variables to empty strings—which can be dangerous in deployment scripts. Starting scripts with strict mode catches most surprises early:

\`\`\`bash
#!/usr/bin/env bash
set -euo pipefail

target_dir="\${1:-./dist}"

if [[ ! -d "$target_dir" ]]; then
  echo "Directory not found: $target_dir" >&2
  exit 1
fi

echo "Cleaning $target_dir..."
\`\`\`

- \`-e\`: exit on non-zero status
- \`-u\`: treat unset variables as errors
- \`-o pipefail\`: fail a pipeline if any command in it fails`,
    comments: [
      {
        author: 'daniel_chen',
        hoursAgo: 5,
        body: `Two gotchas to watch for with \`set -e\`:
1. Arithmetic like \`(( count++ ))\` exits with status 1 when \`count\` starts at 0! Use \`count=$((count + 1))\` instead.
2. Always run \`shellcheck your-script.sh\`—it catches unquoted globs and subtle \`set -e\` edge cases.`,
      },
    ],
  },
  {
    title: 'MongoDB Indexing Tips: Text Search and Compound Index Order (ESR)',
    postType: 'discussion',
    author: 'maya_patel',
    tags: ['mongodb'],
    hoursAgo: 4,
    upvoters: ['daniel_chen', 'liam_oconnor'],
    body: `Two quick MongoDB indexing patterns that keep forum queries fast:

1. **Text search index** for keyword matching across title and body:
\`\`\`javascript
postSchema.index({ title: 'text', body: 'text' });
// Query:
await Post.find({ $text: { $search: 'python pathlib' } }, { score: { $meta: 'textScore' } })
  .sort({ score: { $meta: 'textScore' } })
  .limit(10);
\`\`\`

2. **Compound index key order (ESR rule):** Put **E**quality fields first, **S**ort fields second, and **R**ange fields last:
\`\`\`javascript
postSchema.index({ isPinned: 1, isMain: 1, createdAt: -1 });
\`\`\`

Always verify with \`.explain('executionStats')\` to make sure queries use \`IXSCAN\` instead of \`COLLSCAN\`.`,
    comments: [],
  },
];

async function main() {
  await connectDB();
  await Promise.all([User.init(), Post.init(), Comment.init()]);

  const passwordHash = await bcrypt.hash('ForumSeedPass2026!', 10);
  const usersByName = new Map();

  for (const username of SEED_USERS) {
    let user = await User.findOne({ username });
    if (!user) {
      user = await User.create({
        username,
        passwordHash,
        role: 'user',
        profileVisibility: {
          postsCreated: true,
          postsUpvoted: true,
          comments: true,
          allowComments: true,
          allowAiGathering: true,
        },
      });
      console.log(`Created user: ${username}`);
    } else {
      console.log(`Reusing existing user: ${username}`);
    }
    usersByName.set(username, user);
  }

  let createdPosts = 0;
  let skippedPosts = 0;
  let createdComments = 0;

  for (const item of SEED_POSTS) {
    const existing = await Post.findOne({ title: item.title }).lean();
    if (existing) {
      console.log(`Skipping existing post: "${item.title}"`);
      skippedPosts += 1;
      continue;
    }

    const author = usersByName.get(item.author);
    if (!author) throw new Error(`Unknown seed author: ${item.author}`);

    const tags = [...new Set(item.tags.map(normalizeTag).filter(Boolean))];
    const createdAt = hoursAgo(item.hoursAgo);
    const votes = (item.upvoters || [])
      .map((name) => usersByName.get(name))
      .filter(Boolean)
      .map((u) => ({ user: u._id, value: 1 }));

    const post = await Post.create({
      title: item.title,
      body: item.body,
      tags,
      postType: item.postType || 'discussion',
      ...(item.postType === 'question' ? { questionState: item.questionState || 'unsolved' } : {}),
      author: author._id,
      authorName: author.username,
      score: votes.length,
      votes,
      commentCount: 0,
      createdAt,
      updatedAt: createdAt,
      lastActivityAt: createdAt,
    });

    let latestActivity = createdAt;
    for (const c of item.comments || []) {
      const commentAuthor = usersByName.get(c.author);
      if (!commentAuthor) throw new Error(`Unknown comment author: ${c.author}`);
      const commentTime = hoursAgo(c.hoursAgo);
      await Comment.create({
        post: post._id,
        body: c.body,
        author: commentAuthor._id,
        authorName: commentAuthor.username,
        createdAt: commentTime,
        updatedAt: commentTime,
      });
      createdComments += 1;
      if (commentTime > latestActivity) latestActivity = commentTime;
    }

    if ((item.comments || []).length > 0) {
      await Post.updateOne(
        { _id: post._id },
        { $set: { commentCount: item.comments.length, lastActivityAt: latestActivity } }
      );
    }

    createdPosts += 1;
    console.log(`Created post: "${post.title}" (/posts/${post._id}) [${tags.join(', ')}] with ${(item.comments || []).length} comment(s)`);
  }

  console.log(`\nSummary: ${createdPosts} post(s) created, ${skippedPosts} skipped, ${createdComments} comment(s) created.`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Seed failed:', err);
  await mongoose.disconnect().catch(() => { });
  process.exit(1);
});
