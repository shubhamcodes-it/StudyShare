const state = {
  user: null,
  posts: [],
  dashboardPosts: [],
  dashboardCommunity: [],
  tags: [],
  activeTag: '',
  sort: 'newest',
  view: 'explore',
  query: '',
  openComments: new Set(),
  expandedNotes: new Set(),
  editingId: null,
  authMode: 'login',
  pendingAction: null,
  requestVersion: 0
};

const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const els = {
  topbar: $('#topbar-actions'), sidebarUser: $('#sidebar-user'), grid: $('#notes-grid'), empty: $('#empty-state'), search: $('#search-input'), clearSearch: $('#clear-search'), filters: $('#topic-filters'), sideTopics: $('#sidebar-topics'), results: $('#results-label'), authModal: $('#auth-modal'), noteModal: $('#note-modal'), authForm: $('#auth-form'), noteForm: $('#note-form')
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function initials(name = '?') {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
}
function avatar(user, extra = '') {
  if (!user) return `<span class="avatar ${extra}" style="--avatar:#a49eb2">?</span>`;
  return `<span class="avatar ${extra}" style="--avatar:${escapeHtml(user.avatar || '#7968e8')}">${escapeHtml(initials(user.name))}</span>`;
}
function timeAgo(value) {
  const date = new Date(value);
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (!Number.isFinite(date.getTime())) return 'just now';
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function toast(message, isError = false) {
  const node = document.createElement('div');
  node.className = `toast${isError ? ' error' : ''}`;
  node.textContent = message;
  $('#toast-region').append(node);
  window.setTimeout(() => node.remove(), 3400);
}
async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) }
  });
  let data = {};
  try { data = await response.json(); } catch {}
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

function renderUser() {
  const dashboardLink = $('#dashboard-link');
  const mobileDashboard = $('#mobile-dashboard');
  const myNotes = $('#my-notes-link');
  const mobileMyNotes = $('#mobile-my-notes');
  const myCount = $('#my-count');
  dashboardLink.hidden = !state.user;
  mobileDashboard.hidden = !state.user;
  myNotes.hidden = !state.user;
  mobileMyNotes.hidden = !state.user;
  const ownCount = state.posts.filter((post) => post.isMine).length;
  myCount.textContent = ownCount;
  myCount.hidden = !state.user;
  if (state.user) {
    els.topbar.innerHTML = `<button class="top-login" id="logout-button">Log out</button><button class="create-button" data-create>New note <span>＋</span></button>`;
    els.sidebarUser.innerHTML = `<div class="user-row">${avatar(state.user)}<div class="user-meta"><strong>${escapeHtml(state.user.name)}</strong><span>Your Fieldnotes account</span></div></div>`;
  } else {
    els.topbar.innerHTML = `<button class="top-login" data-auth="login">Log in</button><button class="create-button" data-auth="register">Join the community <span>↗</span></button>`;
    els.sidebarUser.innerHTML = `<div class="user-row"><span class="avatar" style="--avatar:#d8d4e4">✳</span><div class="user-meta"><strong>A little space for you</strong><span>Log in to join in</span></div><button class="user-action" data-auth="login" aria-label="Log in">→</button></div>`;
  }
  const activeExplore = state.view === 'explore';
  $$('.nav-link[data-view]').forEach((button) => button.classList.toggle('is-active', button.dataset.view === state.view));
  $$('.mobile-nav-item[data-view]').forEach((button) => button.classList.toggle('is-active', button.dataset.view === state.view));
  const dashboardActive = state.view === 'dashboard';
  $('#welcome-row').hidden = dashboardActive;
  $('#feature-banner').hidden = dashboardActive;
  $('#library-section').hidden = dashboardActive;
  $('#dashboard-view').hidden = !dashboardActive;
  $('#page-title').innerHTML = activeExplore ? 'Ideas worth <em>keeping.</em>' : 'Your notes, <em>your way.</em>';
  $('#page-subtitle').textContent = activeExplore
    ? 'A growing collection of notes, discoveries, and little things that make life easier.'
    : 'Every useful thought you have shared, all in one place.';
  $('#list-title').textContent = activeExplore ? 'Fresh from the community' : 'Notes you have shared';
  $('#feature-cta').textContent = state.user ? 'Share your first note' : 'Share your first note';
}

function renderFilters() {
  const chips = ['', ...state.tags].slice(0, 8);
  els.filters.innerHTML = chips.map((tag) => `<button class="filter-chip${state.activeTag === tag ? ' is-active' : ''}" data-tag="${escapeHtml(tag)}">${tag ? `# ${escapeHtml(tag)}` : 'All topics'}</button>`).join('');
  els.sideTopics.innerHTML = state.tags.slice(0, 7).map((tag) => `<button class="side-topic${state.activeTag === tag ? ' is-active' : ''}" data-tag="${escapeHtml(tag)}"><span class="topic-dot"></span>${escapeHtml(tag)}</button>`).join('');
}

function commentMarkup(comment, post) {
  const canDelete = state.user && (comment.authorId === state.user.id || post.isMine);
  return `<div class="comment">${avatar(comment.author)}<div class="comment-main"><div class="comment-head"><strong>${escapeHtml(comment.author?.name || 'Community member')}</strong><span>${timeAgo(comment.createdAt)}</span></div><p>${escapeHtml(comment.content)}</p></div>${canDelete ? `<button class="comment-remove" data-delete-comment="${escapeHtml(comment.id)}" aria-label="Remove comment">×</button>` : ''}</div>`;
}

function postMarkup(post) {
  const expanded = state.expandedNotes.has(post.id);
  const commentsOpen = state.openComments.has(post.id);
  const tags = (post.tags || []).map((tag) => `<button class="note-tag" data-tag="${escapeHtml(tag)}"># ${escapeHtml(tag)}</button>`).join('');
  const manageable = post.isMine;
  const body = escapeHtml(post.content);
  const hasLongBody = post.content.length > 190;
  const comments = post.comments || [];
  const commentContent = comments.length
    ? comments.map((comment) => commentMarkup(comment, post)).join('')
    : `<p class="comment-empty" style="margin:2px 0;color:#aaa7b0;font-size:9px">No comments yet. Start the conversation.</p>`;
  return `<article class="note-card" data-post="${escapeHtml(post.id)}">
    <div class="note-card-top"><div class="note-tags">${tags || '<span class="note-tag"># note</span>'}</div>${manageable ? `<div class="card-menu"><button class="card-menu-button" aria-label="Note options" aria-expanded="false">···</button><div class="card-menu-pop" hidden><button data-edit="${escapeHtml(post.id)}">Edit note</button><button class="delete-action" data-delete-post="${escapeHtml(post.id)}">Delete note</button></div></div>` : ''}</div>
    <h3>${escapeHtml(post.title)}</h3>
    <p class="note-body${expanded ? ' is-expanded' : ''}">${body}</p>${hasLongBody ? `<button class="read-more" data-expand="${escapeHtml(post.id)}">${expanded ? 'Show less' : 'Read the note'} <span aria-hidden="true">${expanded ? '↑' : '↓'}</span></button>` : ''}
    <div class="card-bottom"><div class="author-info">${avatar(post.author)}<div class="author-caption"><strong>${escapeHtml(post.author?.name || 'Community member')}</strong><span>${post.updatedAt && post.updatedAt !== post.createdAt ? 'Edited ' : ''}${timeAgo(post.updatedAt || post.createdAt)}</span></div></div><div class="card-actions"><button class="card-action${commentsOpen ? ' is-open' : ''}" data-toggle-comments="${escapeHtml(post.id)}" aria-expanded="${commentsOpen}"><svg viewBox="0 0 24 24"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.8-3.2A7.5 7.5 0 1 1 20 11.5Z"/></svg>${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}</button></div></div>
    ${commentsOpen ? `<section class="comments-panel" aria-label="Comments on ${escapeHtml(post.title)}"><div class="comments-list">${commentContent}</div><form class="comment-form" data-comment-form="${escapeHtml(post.id)}"><input name="content" maxlength="1200" placeholder="Add a thoughtful comment…" aria-label="Write a comment" required />${state.user ? '<button type="submit">Send</button>' : '<button type="button" data-auth="login">Log in</button>'}</form></section>` : ''}
  </article>`;
}

function renderPosts() {
  const filtered = state.posts;
  els.grid.innerHTML = filtered.map(postMarkup).join('');
  els.empty.hidden = filtered.length > 0;
  els.grid.hidden = filtered.length === 0;
  if (!filtered.length) {
    const searched = !!(state.query || state.activeTag);
    $('#empty-title').textContent = state.view === 'mine' && state.user && !searched ? 'Your notebook is waiting' : 'No notes found';
    $('#empty-copy').textContent = state.view === 'mine' && state.user && !searched
      ? 'Share a useful thought and it will live here.'
      : 'Try another search or topic. The right idea is out there.';
  }
  els.results.textContent = `${filtered.length} ${filtered.length === 1 ? 'note' : 'notes'}`;
  $('#footer-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'good idea' : 'good ideas'}, and counting.`;
  const ownCount = state.posts.filter((post) => post.isMine).length;
  $('#my-count').textContent = ownCount;
  if (state.user && state.view === 'mine' && ownCount === 0) {
    $('#empty-title').textContent = 'Your notebook is waiting';
    $('#empty-copy').textContent = 'Share a useful thought and it will live here.';
  }
}

function renderDashboard() {
  const ownPosts = state.dashboardPosts;
  const communityPosts = state.dashboardCommunity;
  const allComments = communityPosts.flatMap((post) => (post.comments || []).map((comment) => ({ comment, post })));
  const receivedComments = ownPosts.reduce((total, post) => total + (post.comments || []).length, 0);
  const writtenComments = allComments.filter(({ comment }) => comment.authorId === state.user.id).length;
  const today = new Date();
  const thisMonth = ownPosts.filter((post) => {
    const created = new Date(post.createdAt);
    return created.getMonth() === today.getMonth() && created.getFullYear() === today.getFullYear();
  }).length;

  $('#dashboard-name').textContent = state.user.name.split(/\s+/)[0];
  $('#dashboard-note-count').textContent = ownPosts.length;
  $('#dashboard-comment-count').textContent = receivedComments;
  $('#dashboard-reply-count').textContent = writtenComments;
  $('#dashboard-month-count').textContent = thisMonth;

  const recentNotes = ownPosts.slice(0, 4);
  $('#dashboard-notes').innerHTML = recentNotes.length
    ? recentNotes.map((post) => {
      const topic = post.tags?.[0] ? '#' + escapeHtml(post.tags[0]) : 'UNTAGGED';
      const commentCount = (post.comments || []).length;
      return '<article class="dashboard-note-row">' +
        '<span class="dashboard-note-mark" aria-hidden="true">✳</span>' +
        '<div class="dashboard-note-copy"><span class="dashboard-note-topic">' + topic + '</span>' +
        '<strong>' + escapeHtml(post.title) + '</strong><span class="dashboard-note-meta">' +
        timeAgo(post.updatedAt || post.createdAt) + ' · ' + commentCount + (commentCount === 1 ? ' comment' : ' comments') +
        '</span></div><button class="dashboard-edit" data-edit="' + escapeHtml(post.id) + '" aria-label="Edit ' + escapeHtml(post.title) + '">Edit <span aria-hidden="true">↗</span></button></article>';
    }).join('')
    : '<div class="dashboard-empty"><span>✳</span><strong>Your first note is waiting.</strong><p>Share something useful and it will show up here.</p><button data-create>Write a note <span aria-hidden="true">＋</span></button></div>';

  const activity = allComments
    .filter(({ post }) => post.isMine)
    .sort((a, b) => new Date(b.comment.createdAt) - new Date(a.comment.createdAt))
    .slice(0, 4);
  $('#dashboard-activity').innerHTML = activity.length
    ? activity.map(({ comment, post }) =>
      '<article class="dashboard-activity-row">' + avatar(comment.author, 'dashboard-activity-avatar') +
        '<div class="dashboard-activity-copy"><div class="dashboard-activity-byline"><strong>' +
        escapeHtml(comment.author?.name || 'Community member') + '</strong><span>' + timeAgo(comment.createdAt) +
        '</span></div><p>' + escapeHtml(comment.content) + '</p><small>on <strong>' +
        escapeHtml(post.title) + '</strong></small></div></article>'
    ).join('')
    : '<div class="dashboard-activity-empty"><span aria-hidden="true">☼</span><p>Conversations on your notes will find a home here.</p></div>';
}

async function loadPosts() {
  const version = ++state.requestVersion;
  if (state.view === 'dashboard') {
    if (!state.user) {
      state.view = 'explore';
      renderUser();
      return;
    }
    try {
      const [ownData, communityData] = await Promise.all([
        api('/api/posts?mine=1&sort=newest'),
        api('/api/posts?sort=newest')
      ]);
      if (version !== state.requestVersion) return;
      state.dashboardPosts = ownData.posts;
      state.dashboardCommunity = communityData.posts;
      state.posts = ownData.posts;
      state.tags = ownData.tags;
      renderUser();
      renderDashboard();
    } catch (error) {
      toast(error.message, true);
    }
    return;
  }
  const params = new URLSearchParams({ sort: state.sort });
  if (state.query) params.set('q', state.query);
  if (state.activeTag) params.set('tag', state.activeTag);
  if (state.view === 'mine') params.set('mine', '1');
  try {
    const data = await api(`/api/posts?${params}`);
    if (version !== state.requestVersion) return;
    state.posts = data.posts;
    state.tags = data.tags;
    renderUser();
    renderFilters();
    renderPosts();
    const stats = await api('/api/stats');
    $('#stat-notes').textContent = stats.notes;
    $('#stat-writers').textContent = stats.writers;
  } catch (error) {
    toast(error.message, true);
  }
}

function setAuthMode(mode) {
  state.authMode = mode;
  const register = mode === 'register';
  $('#auth-kicker').textContent = register ? 'MAKE YOURSELF AT HOME' : 'YOUR SPACE IS WAITING';
  $('#auth-title').textContent = register ? 'Join the community' : 'Welcome back';
  $('#auth-intro').textContent = register ? 'Start collecting and sharing the ideas that stick.' : 'Pick up where your curiosity left off.';
  $('#name-field').hidden = !register;
  $('#auth-form').elements.name.required = register;
  $('#auth-form').elements.password.autocomplete = register ? 'new-password' : 'current-password';
  $('#auth-submit').innerHTML = register ? 'Create my account <span>→</span>' : 'Log in <span>→</span>';
  $('#auth-switch-copy').textContent = register ? 'Already have an account?' : 'New around here?';
  $('#auth-switch').textContent = register ? 'Log in' : 'Create an account';
  $('#auth-error').textContent = '';
}
function openAuth(mode = 'login', action = null) {
  state.pendingAction = action;
  setAuthMode(mode);
  if (els.noteModal.open) els.noteModal.close();
  if (!els.authModal.open) els.authModal.showModal();
}
function openNote(post = null) {
  if (!state.user) return openAuth('register', post ? { type: 'edit', id: post.id } : { type: 'create' });
  state.editingId = post?.id || null;
  const form = els.noteForm;
  form.reset();
  $('#note-error').textContent = '';
  $('#note-modal-title').textContent = post ? 'Edit your note' : 'Share a note';
  $('#note-modal-kicker').textContent = post ? 'A QUICK POLISH' : 'ADD SOMETHING GOOD';
  $('#note-submit').innerHTML = post ? 'Save changes <span>✓</span>' : 'Publish note <span>↗</span>';
  if (post) {
    form.elements.title.value = post.title;
    form.elements.content.value = post.content;
    form.elements.tags.value = (post.tags || []).join(', ');
  }
  if (els.authModal.open) els.authModal.close();
  els.noteModal.showModal();
}

async function continuePendingAction() {
  const action = state.pendingAction;
  state.pendingAction = null;
  if (action?.type === 'create') openNote();
  if (action?.type === 'edit') {
    const post = state.posts.find((entry) => entry.id === action.id);
    if (post) openNote(post);
  }
  if (action?.type === 'comment') {
    state.openComments.add(action.id);
    await loadPosts();
    document.querySelector(`[data-post="${CSS.escape(action.id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function confirmDelete(message) { return window.confirm(message); }

document.addEventListener('click', async (event) => {
  const authButton = event.target.closest('[data-auth]');
  if (authButton) return openAuth(authButton.dataset.auth);

  const createButton = event.target.closest('[data-create], #feature-cta, #mobile-create');
  if (createButton) return openNote();

  const closeButton = event.target.closest('[data-close]');
  if (closeButton) return $(`#${closeButton.dataset.close}`).close();

  if (event.target.closest('#auth-switch')) {
    setAuthMode(state.authMode === 'login' ? 'register' : 'login');
    return;
  }
  if (event.target.closest('#logout-button')) {
    try {
      await api('/api/auth/logout', { method: 'POST' });
      state.user = null;
      state.view = 'explore';
      state.openComments.clear();
      renderUser();
      await loadPosts();
      toast('You are logged out. See you soon.');
    } catch (error) { toast(error.message, true); }
    return;
  }
  const viewButton = event.target.closest('[data-view]');
  if (viewButton) {
    if (['mine', 'dashboard'].includes(viewButton.dataset.view) && !state.user) return openAuth('login');
    state.view = viewButton.dataset.view;
    state.activeTag = '';
    renderUser();
    await loadPosts();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  const tagButton = event.target.closest('[data-tag]');
  if (tagButton) {
    state.activeTag = state.activeTag === tagButton.dataset.tag ? '' : tagButton.dataset.tag;
    state.view = 'explore';
    renderUser();
    await loadPosts();
    return;
  }
  const sortButton = event.target.closest('[data-sort]');
  if (sortButton) {
    state.sort = sortButton.dataset.sort;
    $$('.sort-button').forEach((button) => button.classList.toggle('is-selected', button === sortButton));
    await loadPosts();
    return;
  }
  const resetButton = event.target.closest('#reset-filters');
  if (resetButton) {
    state.query = '';
    state.activeTag = '';
    state.view = 'explore';
    els.search.value = '';
    els.clearSearch.hidden = true;
    renderUser();
    await loadPosts();
    return;
  }
  const clearButton = event.target.closest('#clear-search');
  if (clearButton) {
    state.query = '';
    els.search.value = '';
    clearButton.hidden = true;
    await loadPosts();
    els.search.focus();
    return;
  }
  const menuButton = event.target.closest('.card-menu-button');
  if (menuButton) {
    const pop = $('.card-menu-pop', menuButton.parentElement);
    const willOpen = pop.hidden;
    $$('.card-menu-pop').forEach((menu) => { menu.hidden = true; menu.parentElement.querySelector('.card-menu-button')?.setAttribute('aria-expanded', 'false'); });
    pop.hidden = !willOpen;
    menuButton.setAttribute('aria-expanded', String(willOpen));
    return;
  }
  const editButton = event.target.closest('[data-edit]');
  if (editButton) {
    const post = state.posts.find((entry) => entry.id === editButton.dataset.edit);
    if (post) openNote(post);
    return;
  }
  const deletePostButton = event.target.closest('[data-delete-post]');
  if (deletePostButton) {
    const post = state.posts.find((entry) => entry.id === deletePostButton.dataset.deletePost);
    if (!post || !confirmDelete(`Delete “${post.title}”? Comments on this note will be removed too.`)) return;
    try {
      await api(`/api/posts/${encodeURIComponent(post.id)}`, { method: 'DELETE' });
      state.openComments.delete(post.id);
      toast('Note deleted.');
      await loadPosts();
    } catch (error) { toast(error.message, true); }
    return;
  }
  const commentToggle = event.target.closest('[data-toggle-comments]');
  if (commentToggle) {
    const postId = commentToggle.dataset.toggleComments;
    if (!state.user) return openAuth('login', { type: 'comment', id: postId });
    if (state.openComments.has(postId)) state.openComments.delete(postId);
    else state.openComments.add(postId);
    renderPosts();
    return;
  }
  const expandButton = event.target.closest('[data-expand]');
  if (expandButton) {
    const postId = expandButton.dataset.expand;
    if (state.expandedNotes.has(postId)) state.expandedNotes.delete(postId);
    else state.expandedNotes.add(postId);
    renderPosts();
    return;
  }
  const deleteCommentButton = event.target.closest('[data-delete-comment]');
  if (deleteCommentButton) {
    const commentId = deleteCommentButton.dataset.deleteComment;
    if (!confirmDelete('Remove this comment?')) return;
    try {
      await api(`/api/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
      toast('Comment removed.');
      await loadPosts();
    } catch (error) { toast(error.message, true); }
  }
});

els.authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(els.authForm);
  const body = Object.fromEntries(formData.entries());
  const button = $('#auth-submit');
  button.disabled = true;
  button.textContent = state.authMode === 'register' ? 'Creating your account…' : 'Logging you in…';
  $('#auth-error').textContent = '';
  try {
    const data = await api(`/api/auth/${state.authMode}`, { method: 'POST', body: JSON.stringify(body) });
    state.user = data.user;
    els.authForm.reset();
    els.authModal.close();
    renderUser();
    await loadPosts();
    toast(state.authMode === 'register' ? `Welcome to Fieldnotes, ${data.user.name.split(' ')[0]}!` : `Welcome back, ${data.user.name.split(' ')[0]}!`);
    await continuePendingAction();
  } catch (error) {
    $('#auth-error').textContent = error.message;
  } finally {
    button.disabled = false;
    $('#auth-submit').innerHTML = state.authMode === 'register' ? 'Create my account <span>→</span>' : 'Log in <span>→</span>';
  }
});

els.noteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(els.noteForm);
  const body = Object.fromEntries(formData.entries());
  body.tags = body.tags.split(',').map((tag) => tag.trim()).filter(Boolean);
  const button = $('#note-submit');
  button.disabled = true;
  button.textContent = state.editingId ? 'Saving…' : 'Publishing…';
  $('#note-error').textContent = '';
  try {
    const endpoint = state.editingId ? `/api/posts/${encodeURIComponent(state.editingId)}` : '/api/posts';
    const method = state.editingId ? 'PATCH' : 'POST';
    const data = await api(endpoint, { method, body: JSON.stringify(body) });
    if (state.view !== 'mine' && state.view !== 'dashboard') state.view = 'explore';
    state.query = '';
    state.activeTag = '';
    els.search.value = '';
    els.clearSearch.hidden = true;
    els.noteModal.close();
    toast(state.editingId ? 'Your note is up to date.' : 'Your note is out in the world.');
    state.openComments.delete(data.post.id);
    await loadPosts();
    document.querySelector(`[data-post="${CSS.escape(data.post.id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    els.noteForm.reset();
    state.editingId = null;
  } catch (error) {
    $('#note-error').textContent = error.message;
  } finally {
    button.disabled = false;
    $('#note-submit').innerHTML = state.editingId ? 'Save changes <span>✓</span>' : 'Publish note <span>↗</span>';
  }
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('[data-comment-form]');
  if (!form) return;
  event.preventDefault();
  const postId = form.dataset.commentForm;
  const input = form.elements.content;
  const submit = form.querySelector('button[type="submit"]');
  if (!state.user) return openAuth('login', { type: 'comment', id: postId });
  if (submit) submit.disabled = true;
  try {
    await api(`/api/posts/${encodeURIComponent(postId)}/comments`, { method: 'POST', body: JSON.stringify({ content: input.value }) });
    state.openComments.add(postId);
    await loadPosts();
    const card = document.querySelector(`[data-post="${CSS.escape(postId)}"]`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const nextInput = card?.querySelector('.comment-form input');
    nextInput?.focus();
    toast('Comment added. Thanks for joining in.');
  } catch (error) {
    toast(error.message, true);
    if (submit) submit.disabled = false;
  }
});

let searchTimer;
els.search.addEventListener('input', () => {
  state.query = els.search.value.trim();
  els.clearSearch.hidden = !els.search.value;
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => loadPosts(), 240);
});

document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    els.search.focus();
  }
  if (event.key === 'Escape') $$('.card-menu-pop').forEach((menu) => { menu.hidden = true; });
});

async function initialize() {
  try {
    const data = await api('/api/session');
    state.user = data.user;
    renderUser();
    await loadPosts();
  } catch (error) {
    renderUser();
    toast(error.message, true);
  }
}

initialize();

