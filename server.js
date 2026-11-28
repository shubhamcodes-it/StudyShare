const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const root = __dirname;
const publicDir = path.join(root, 'public');
const dataDir = path.join(root, 'data');
const dbPath = path.join(dataDir, 'db.json');
const sessionCookie = 'fieldnotes_session';
const sessions = new Map();
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

fs.mkdirSync(dataDir, { recursive: true });

function id() { return crypto.randomUUID(); }
function ago(days, hours = 0) { return new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString(); }
function starterDb() {
  const users = [
    { id: 'seed_maya', name: 'Maya Chen', email: 'maya@example.test', avatar: '#8d7cf6' },
    { id: 'seed_jules', name: 'Jules Rivera', email: 'jules@example.test', avatar: '#e89476' },
    { id: 'seed_noah', name: 'Noah Williams', email: 'noah@example.test', avatar: '#5aa897' },
    { id: 'seed_amina', name: 'Amina Patel', email: 'amina@example.test', avatar: '#dfb84f' }
  ];
  const posts = [
    { id: 'note_1', authorId: 'seed_maya', title: 'A tiny guide to getting unstuck', content: 'When a project feels too big, I write down the smallest visible next step. Not the plan for the whole week — just the one thing I can do in the next 15 minutes.\n\nThen I set a timer, close every other tab, and start before I feel ready. Momentum usually shows up after the first small win.', tags: ['productivity', 'mindset'], createdAt: ago(0, 2), updatedAt: ago(0, 2) },
    { id: 'note_2', authorId: 'seed_jules', title: 'My favorite way to learn a new concept', content: 'After reading about something new, I explain it to an imaginary friend using only simple words. Anywhere I stumble is a signal: that is the bit I need to understand better.\n\nA messy explanation is a great first draft. Keep the notes honest and the jargon out.', tags: ['learning', 'study tips'], createdAt: ago(0, 6), updatedAt: ago(0, 6) },
    { id: 'note_3', authorId: 'seed_noah', title: 'Three questions I ask before a meeting', content: '1. What decision do we need to make?\n2. What does everyone need to know beforehand?\n3. Who will own the next step?\n\nIf I cannot answer the first one, the meeting probably wants to be a short note instead.', tags: ['work', 'communication'], createdAt: ago(1, 1), updatedAt: ago(1, 1) },
    { id: 'note_4', authorId: 'seed_amina', title: 'A no-fuss weekly reset', content: 'On Sunday evening, I spend ten minutes clearing my desk, checking the calendar, and choosing three priorities. That is the whole ritual.\n\nI leave a little white space too. A plan that has room to breathe is the one I can actually follow.', tags: ['habits', 'wellbeing'], createdAt: ago(2, 3), updatedAt: ago(2, 3) },
    { id: 'note_5', authorId: 'seed_maya', title: 'A note on taking creative breaks', content: 'A break does not have to be productive to be useful. A walk around the block, a cup of tea, or ten minutes away from the screen can give a hard problem some space.\n\nI keep a small list of things that help me reset, so I do not have to decide in the moment.', tags: ['creativity', 'wellbeing'], createdAt: ago(4, 2), updatedAt: ago(4, 2) },
    { id: 'note_6', authorId: 'seed_jules', title: 'Make your notes findable later', content: 'Give each note a specific title, add a few useful tags, and put the takeaway in the first sentence. Future you is usually in a hurry.\n\nA note is only useful if you can find it when you need it.', tags: ['note taking', 'learning'], createdAt: ago(6, 5), updatedAt: ago(6, 5) }
  ];
  const comments = [
    { id: 'comment_1', postId: 'note_1', authorId: 'seed_amina', content: 'The 15-minute timer makes this feel so much more doable. Trying it today.', createdAt: ago(0, 1) },
    { id: 'comment_2', postId: 'note_2', authorId: 'seed_maya', content: 'Love this. Explaining it out loud is my favorite test for whether I really understand something.', createdAt: ago(0, 4) },
    { id: 'comment_3', postId: 'note_3', authorId: 'seed_jules', content: 'The last question is a great one to end on.', createdAt: ago(0, 8) },
    { id: 'comment_4', postId: 'note_4', authorId: 'seed_noah', content: 'Leaving white space is the part I always forget. Thanks for the reminder.', createdAt: ago(1, 2) }
  ];
  return { users, posts, comments };
}

function loadDb() {
  try {
    const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    if (Array.isArray(db.users) && Array.isArray(db.posts) && Array.isArray(db.comments)) return db;
  } catch {}
  const db = starterDb();
  saveDb(db);
  return db;
}
let db = loadDb();
function saveDb(next = db) {
  const temporaryPath = `${dbPath}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(next, null, 2));
  fs.renameSync(temporaryPath, dbPath);
}

function publicUser(user) {
  return user ? { id: user.id, name: user.name, avatar: user.avatar || '#7968e8' } : null;
}
function userFor(idValue) { return db.users.find((user) => user.id === idValue); }
function cookieValue(header, name) {
  const entry = (header || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : '';
}
function currentUser(req) {
  const token = cookieValue(req.headers.cookie, sessionCookie);
  const userId = sessions.get(token);
  if (!userId) return null;
  const user = userFor(userId);
  if (!user) sessions.delete(token);
  return user || null;
}
function startSession(res, user) {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, user.id);
  res.setHeader('Set-Cookie', `${sessionCookie}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
}
function json(res, status, data, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders });
  res.end(JSON.stringify(data));
}
function fail(res, status, message) { json(res, status, { error: message }); }
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) { reject(Object.assign(new Error('Request body is too large.'), { status: 413 })); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(Object.assign(new Error('Please send valid JSON.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function clean(value, max = 9000) { return String(value ?? '').trim().slice(0, max); }
function postView(post, user) {
  const author = userFor(post.authorId);
  const comments = db.comments.filter((comment) => comment.postId === post.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((comment) => ({ ...comment, author: publicUser(userFor(comment.authorId)) }));
  return { ...post, author: publicUser(author), comments, commentCount: comments.length, isMine: !!user && user.id === post.authorId };
}
function isObject(value) { return value && typeof value === 'object' && !Array.isArray(value); }

async function handleApi(req, res, url) {
  const user = currentUser(req);
  if (req.method === 'GET' && url.pathname === '/api/session') {
    return json(res, 200, { user: publicUser(user) });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/register') {
    const body = await readBody(req);
    const name = clean(body.name, 40);
    const email = clean(body.email, 180).toLowerCase();
    const password = String(body.password || '');
    if (name.length < 2) return fail(res, 400, 'Please enter a name with at least 2 characters.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, 'Enter a valid email address.');
    if (password.length < 8 || password.length > 128) return fail(res, 400, 'Your password must be between 8 and 128 characters.');
    if (db.users.some((existing) => existing.email === email)) return fail(res, 409, 'An account with that email already exists. Try logging in instead.');
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = (await scrypt(password, salt, 64)).toString('hex');
    const created = { id: id(), name, email, salt, passwordHash, avatar: `hsl(${Math.floor(Math.random() * 360)} 48% 58%)` };
    db.users.push(created);
    saveDb();
    startSession(res, created);
    return json(res, 201, { user: publicUser(created) });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/login') {
    const body = await readBody(req);
    const email = clean(body.email, 180).toLowerCase();
    const password = String(body.password || '');
    const found = db.users.find((existing) => existing.email === email && existing.passwordHash);
    if (!found) return fail(res, 401, 'That email and password combination did not match.');
    const candidate = await scrypt(password, found.salt, 64);
    const stored = Buffer.from(found.passwordHash, 'hex');
    if (stored.length !== candidate.length || !crypto.timingSafeEqual(stored, candidate)) return fail(res, 401, 'That email and password combination did not match.');
    startSession(res, found);
    return json(res, 200, { user: publicUser(found) });
  }
  if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
    const token = cookieValue(req.headers.cookie, sessionCookie);
    sessions.delete(token);
    res.setHeader('Set-Cookie', `${sessionCookie}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    return json(res, 200, { ok: true });
  }
  if (req.method === 'GET' && url.pathname === '/api/stats') {
    return json(res, 200, { notes: db.posts.length, writers: new Set(db.posts.map((post) => post.authorId)).size });
  }
  if (req.method === 'GET' && url.pathname === '/api/posts') {
    const term = clean(url.searchParams.get('q'), 120).toLocaleLowerCase();
    const tag = clean(url.searchParams.get('tag'), 50).toLocaleLowerCase();
    const mine = url.searchParams.get('mine') === '1';
    const sort = url.searchParams.get('sort') === 'popular' ? 'popular' : 'newest';
    let posts = db.posts.filter((post) => {
      if (mine && (!user || post.authorId !== user.id)) return false;
      if (tag && !post.tags.includes(tag)) return false;
      const authorName = userFor(post.authorId)?.name || '';
      const searchable = [post.title, post.content, authorName, ...(post.tags || [])].join(' ').toLocaleLowerCase();
      return !term || searchable.includes(term);
    });
    posts.sort((a, b) => sort === 'popular'
      ? db.comments.filter((comment) => comment.postId === b.id).length - db.comments.filter((comment) => comment.postId === a.id).length || b.createdAt.localeCompare(a.createdAt)
      : b.createdAt.localeCompare(a.createdAt));
    return json(res, 200, { posts: posts.map((post) => postView(post, user)), tags: [...new Set(db.posts.flatMap((post) => post.tags || []))].sort() });
  }
  if (req.method === 'POST' && url.pathname === '/api/posts') {
    if (!user) return fail(res, 401, 'Log in to share a note.');
    const body = await readBody(req);
    const title = clean(body.title, 120);
    const content = clean(body.content, 9000);
    const tags = [...new Set((Array.isArray(body.tags) ? body.tags : String(body.tags || '').split(','))
      .map((entry) => clean(entry, 30).replace(/^#/, '').toLocaleLowerCase()).filter(Boolean))].slice(0, 5);
    if (title.length < 4) return fail(res, 400, 'Give your note a title with at least 4 characters.');
    if (content.length < 10) return fail(res, 400, 'Add a little more to your note (at least 10 characters).');
    const created = { id: id(), authorId: user.id, title, content, tags, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    db.posts.push(created);
    saveDb();
    return json(res, 201, { post: postView(created, user) });
  }
  const postRoute = url.pathname.match(/^\/api\/posts\/([^/]+)$/);
  if (postRoute && req.method === 'PATCH') {
    if (!user) return fail(res, 401, 'Log in to edit your notes.');
    const post = db.posts.find((entry) => entry.id === postRoute[1]);
    if (!post) return fail(res, 404, 'That note could not be found.');
    if (post.authorId !== user.id) return fail(res, 403, 'You can only edit notes you wrote.');
    const body = await readBody(req);
    const title = clean(body.title, 120);
    const content = clean(body.content, 9000);
    const tags = [...new Set((Array.isArray(body.tags) ? body.tags : String(body.tags || '').split(','))
      .map((entry) => clean(entry, 30).replace(/^#/, '').toLocaleLowerCase()).filter(Boolean))].slice(0, 5);
    if (title.length < 4) return fail(res, 400, 'Give your note a title with at least 4 characters.');
    if (content.length < 10) return fail(res, 400, 'Add a little more to your note (at least 10 characters).');
    Object.assign(post, { title, content, tags, updatedAt: new Date().toISOString() });
    saveDb();
    return json(res, 200, { post: postView(post, user) });
  }
  if (postRoute && req.method === 'DELETE') {
    if (!user) return fail(res, 401, 'Log in to delete your notes.');
    const index = db.posts.findIndex((entry) => entry.id === postRoute[1]);
    if (index < 0) return fail(res, 404, 'That note could not be found.');
    if (db.posts[index].authorId !== user.id) return fail(res, 403, 'You can only delete notes you wrote.');
    db.posts.splice(index, 1);
    db.comments = db.comments.filter((comment) => comment.postId !== postRoute[1]);
    saveDb();
    return json(res, 200, { ok: true });
  }
  const commentsRoute = url.pathname.match(/^\/api\/posts\/([^/]+)\/comments$/);
  if (commentsRoute && req.method === 'POST') {
    if (!user) return fail(res, 401, 'Log in to join the conversation.');
    const post = db.posts.find((entry) => entry.id === commentsRoute[1]);
    if (!post) return fail(res, 404, 'That note could not be found.');
    const body = await readBody(req);
    const content = clean(body.content, 1200);
    if (content.length < 2) return fail(res, 400, 'Write a little more before posting your comment.');
    const comment = { id: id(), postId: post.id, authorId: user.id, content, createdAt: new Date().toISOString() };
    db.comments.push(comment);
    saveDb();
    return json(res, 201, { comment: { ...comment, author: publicUser(user) } });
  }
  const commentRoute = url.pathname.match(/^\/api\/comments\/([^/]+)$/);
  if (commentRoute && req.method === 'DELETE') {
    if (!user) return fail(res, 401, 'Log in to remove a comment.');
    const comment = db.comments.find((entry) => entry.id === commentRoute[1]);
    if (!comment) return fail(res, 404, 'That comment could not be found.');
    const post = db.posts.find((entry) => entry.id === comment.postId);
    if (comment.authorId !== user.id && post?.authorId !== user.id) return fail(res, 403, 'You can only remove your own comments.');
    db.comments = db.comments.filter((entry) => entry.id !== commentRoute[1]);
    saveDb();
    return json(res, 200, { ok: true });
  }
  return fail(res, 404, 'API route not found.');
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || 'localhost'}`); }
  catch { return fail(res, 400, 'Invalid request URL.'); }
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'This method is not supported.');
    const requested = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const filePath = path.resolve(publicDir, `.${requested}`);
    if (!filePath.startsWith(publicDir + path.sep)) return fail(res, 403, 'Forbidden.');
    let contents;
    try { contents = fs.readFileSync(filePath); }
    catch { contents = fs.readFileSync(path.join(publicDir, 'index.html')); }
    res.writeHead(200, { 'Content-Type': mimeTypes[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': path.extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=3600' });
    res.end(req.method === 'HEAD' ? undefined : contents);
  } catch (error) {
    if (!res.headersSent) fail(res, error.status || 500, error.status ? error.message : 'Something went wrong. Please try again.');
    else res.destroy();
    if (!error.status) console.error(error);
  }
});

const port = Number(process.env.PORT) || 8000;
const host = process.env.HOST || 'localhost';
server.listen(port, host, () => console.log(`Fieldnotes is ready at http://localhost:${port}`));

