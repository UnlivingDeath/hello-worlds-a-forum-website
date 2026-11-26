const express = require('express');
const mongoose = require('mongoose');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Report = require('../models/Report');
const PostVoteEvent = require('../models/PostVoteEvent');
const { requireAuth, requireApiAuth, isModerator } = require('../middleware/auth');
const { normalizeTag } = require('../utils/tag-taxonomy');
const { parseTags, parsePollOptions } = require('../utils/post-input');
const getTrendingPosts = require('../services/trending');


const router = express.Router();


const VOTE_MILESTONES = [5, 10, 25, 50, 100, 250, 500];






function buildSort(sort) {
  if (sort === 'votes') return { score: -1 };
  if (sort === 'active') return { lastActivityAt: -1 };
  return { createdAt: -1 }; 
}

async function addAuthorRoles(posts) {
  const ids = [...new Set(posts.map((post) => post.author.toString()))];
  const users = await User.find({ _id: { $in: ids } }).select('_id role').lean();
  const roles = new Map(users.map((account) => [account._id.toString(), account.role]));
  posts.forEach((post) => { post.authorRole = roles.get(post.author.toString()) || 'user'; });
}

async function findSearchPosts(filter, sort) {
  const pinned = await Post.find({ $and: [filter, { isPinned: true }] }).sort({ createdAt: 1 }).limit(100);
  const normalLimit = Math.max(0, 100 - pinned.length);
  const normal = normalLimit
    ? await Post.find({ $and: [filter, { isPinned: { $ne: true } }] }).sort(buildSort(sort)).limit(normalLimit)
    : [];
  return [...pinned, ...normal];
}

async function findIndexPosts(sort) {
  const pinned = await Post.find({ isPinned: true, isMain: true }).sort({ createdAt: 1 }).limit(100);
  const normalLimit = Math.max(0, 100 - pinned.length);
  const normal = normalLimit
    ? await Post.find({ isPinned: { $ne: true } }).sort(buildSort(sort)).limit(normalLimit)
    : [];
  return [...pinned, ...normal];
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/', async (req, res) => {
  const sort = req.query.sort || 'latest';
  const [posts, trendingPosts] = await Promise.all([
    findIndexPosts(sort),
    getTrendingPosts(100),
  ]);
  await addAuthorRoles(posts);
  await addAuthorRoles(trendingPosts);
  const reports = isModerator(req.currentUser) ? await Report.find({ status: 'open' }).sort({ createdAt: -1 }).limit(10).lean() : [];
  res.render('index', { posts, trendingPosts, query: '', activeTags: [], activeUsers: '', activeSort: sort, reports });
});













router.post('/posts/:id/vote', requireAuth, async (req, res) => {
  const value = parseInt(req.body.value, 10);
  if (value !== 1 && value !== -1) return res.status(400).send('Invalid vote value');

  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).render('404');

  const userId = req.session.user.id;
  const existing = post.votes.find((v) => v.user.toString() === userId);
  const eventDirection = existing && existing.value === value ? 'remove' : value === 1 ? 'upvote' : 'downvote';
  const scoreBefore = post.score;

  if (existing && existing.value === value) {
    post.score -= existing.value;
    post.votes = post.votes.filter((v) => v.user.toString() !== userId);
  } else if (existing) {
    post.score += value - existing.value;
    existing.value = value;
  } else {
    post.score += value;
    post.votes.push({ user: userId, value });
  }

  await post.save();
  await PostVoteEvent.create({ post: post._id, user: userId, source: 'post', direction: eventDirection })
    .catch((error) => console.error('Unable to record post vote activity:', error.message));

  
  
  if (post.author.toString() !== userId) {
    for (const milestone of VOTE_MILESTONES) {
      if (scoreBefore < milestone && post.score >= milestone) {
        
        const alreadyNotified = await Notification.findOne({
          recipient: post.author,
          post: post._id,
          type: 'upvote_milestone',
          message: new RegExp(`${milestone} upvote`),
        });
        if (!alreadyNotified) {
          await Notification.create({
            recipient: post.author,
            type: 'upvote_milestone',
            post: post._id,
            postTitle: post.title,
            actorName: null,
            message: `your post "${post.title}" reached ${milestone} upvote${milestone === 1 ? '' : 's'}!`,
            link: `/posts/${post._id}`,
          });
        }
        break; 
      }
    }
  }

  res.redirect(req.get('Referer') || '/');
});
router.get('/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  const sort = req.query.sort || 'latest';
  const activeUsers = typeof req.query.users === 'string'
    ? req.query.users.trim()
    : Array.isArray(req.query.users) ? req.query.users.join(', ').trim() : '';
  const usernames = [...new Set(activeUsers.split(',').map((username) => username.trim().replace(/^@/, '')).filter(Boolean))];

  let requestedTags = req.query.tags || [];
  if (typeof requestedTags === 'string') requestedTags = [requestedTags];
  if (req.query.tag) requestedTags.push(req.query.tag);
  const tags = [...new Set(requestedTags.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))];

  const filter = {};
  if (usernames.length) {
    const accounts = await User.find({
      username: { $in: usernames.map((username) => new RegExp(`^${escapeRegex(username)}$`, 'i')) },
    }).select('_id').lean();
    filter.author = { $in: accounts.map((account) => account._id) };
  }
  const languageTags = tags.map(normalizeTag).filter(Boolean);
  if (languageTags.length) filter.tags = { $all: [...new Set(languageTags)] };
  if (tags.includes('pinned')) filter.isPinned = true;
  if (tags.includes('main')) filter.isMain = true;
  if (tags.includes('solved-question')) { filter.postType = 'question'; filter.questionState = 'solved'; }
  if (tags.includes('unsolved-question')) { filter.postType = 'question'; filter.questionState = 'unsolved'; }

  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: regex }, { body: regex }];
  }

  const posts = await findSearchPosts(filter, sort);
  await addAuthorRoles(posts);
  const trendingPosts = await getTrendingPosts(100);
  await addAuthorRoles(trendingPosts);
  const reports = isModerator(req.currentUser) ? await Report.find({ status: 'open' }).sort({ createdAt: -1 }).limit(10).lean() : [];
  res.render('index', { posts, trendingPosts, query: q, activeTags: tags, activeUsers, activeSort: sort, reports });
});

function publicPost(post) {
  const authorRole = post.authorRole;
  const value = typeof post.toObject === 'function' ? post.toObject() : { ...post };
  delete value.votes;
  if (value.poll?.options) {
    value.poll.options = value.poll.options.map((option) => ({
      title: option.title,
      voteCount: option.votes?.length || 0,
    }));
  }
  if (authorRole) value.authorRole = authorRole;
  return value;
}

function validateApiPostInput(body, { create = false, moderator = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'A JSON object is required.' };
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) return { error: 'A title is required.' };
  if (title.length > 140) return { error: 'Title must be 140 characters or fewer.' };

  const content = body.body === undefined ? '' : body.body;
  if (typeof content !== 'string' || content.length > 10000) {
    return { error: 'Body must be a string of 10,000 characters or fewer.' };
  }

  if (body.commentsDisabled !== undefined && typeof body.commentsDisabled !== 'boolean') {
    return { error: 'commentsDisabled must be a boolean.' };
  }

  const { tags, invalid } = parseTags(body.tags);
  if (invalid.length) return { error: `Unsupported tag: ${invalid[0]}` };

  const result = {
    title,
    body: content.trim(),
    tags,
    commentsDisabled: body.commentsDisabled === true,
  };

  if (create) {
    const postType = body.postType === undefined ? 'discussion' : body.postType;
    if (!['discussion', 'poll', 'question'].includes(postType)) {
      return { error: 'postType must be discussion, poll, or question.' };
    }
    result.postType = postType;
    if (postType === 'question') result.questionState = 'unsolved';
    if (postType === 'poll') {
      const question = body.pollQuestion === undefined ? '' : body.pollQuestion;
      if (typeof question !== 'string') return { error: 'pollQuestion must be a string.' };
      const parsedPoll = parsePollOptions(body.pollOptions);
      if (!parsedPoll.valid) return { error: 'A poll needs between 2 and 8 non-empty options.' };
      if (parsedPoll.values.some((option) => typeof option !== 'string')) {
        return { error: 'Poll options must be strings.' };
      }
      if (parsedPoll.options.some((option) => option.title.length > 100)) {
        return { error: 'Poll options must be 100 characters or fewer.' };
      }
      result.poll = { question: question.trim().slice(0, 200), options: parsedPoll.options };
    }
  } else if (body.questionState !== undefined) {
    if (!['solved', 'unsolved'].includes(body.questionState)) {
      return { error: 'questionState must be solved or unsolved.' };
    }
    result.questionState = body.questionState;
  }

  if (moderator) {
    for (const key of ['isPinned', 'isMain']) {
      if (body[key] !== undefined && typeof body[key] !== 'boolean') {
        return { error: `${key} must be a boolean.` };
      }
      if (body[key] !== undefined) result[key] = body[key];
    }
    if (result.isPinned === false) result.isMain = false;
    if (result.isMain === true && result.isPinned !== true) {
      return { error: 'isMain requires isPinned to be true.' };
    }
  }

  return { data: result };
}

/**
 * @swagger
 * tags:
 *   - name: Posts
 *     description: Read, create, update, and delete forum posts.
 * components:
 *   schemas:
 *     ApiPost:
 *       type: object
 *       properties:
 *         _id: { type: string, readOnly: true }
 *         title: { type: string, maxLength: 140 }
 *         body: { type: string, maxLength: 10000 }
 *         tags:
 *           type: array
 *           items: { type: string }
 *         postType:
 *           type: string
 *           enum: [discussion, poll, question]
 *         questionState:
 *           type: string
 *           enum: [unsolved, solved]
 *         commentsDisabled: { type: boolean }
 *         author: { type: string, readOnly: true, description: Derived from the authenticated session. }
 *         authorName: { type: string, readOnly: true }
 *         authorRole: { type: string, readOnly: true }
 *         score: { type: integer, readOnly: true }
 *         commentCount: { type: integer, readOnly: true }
 *         isPinned: { type: boolean, description: Settable by admins and creators only. }
 *         isMain: { type: boolean, description: Settable by admins and creators only. }
 *         createdAt: { type: string, format: date-time, readOnly: true }
 *         updatedAt: { type: string, format: date-time, readOnly: true }
 *         editedAt: { type: string, format: date-time, nullable: true, readOnly: true }
 *         poll:
 *           type: object
 *           properties:
 *             question: { type: string, maxLength: 200 }
 *             options:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   title: { type: string, maxLength: 100 }
 *                   voteCount: { type: integer, readOnly: true }
 *     CreatePost:
 *       type: object
 *       required: [title]
 *       properties:
 *         title: { type: string, maxLength: 140 }
 *         body: { type: string, maxLength: 10000 }
 *         tags:
 *           type: array
 *           items: { type: string, enum: [javascript, sql, html, css, python, bash, typescript, java, c#, c++, c, php, assembly, mongodb, react, node, express] }
 *         postType: { type: string, enum: [discussion, poll, question], default: discussion }
 *         commentsDisabled: { type: boolean, default: false }
 *         pollQuestion: { type: string, maxLength: 200 }
 *         pollOptions:
 *           type: array
 *           minItems: 2
 *           maxItems: 8
 *           items: { type: string, maxLength: 100 }
 *         isPinned: { type: boolean, description: Admins and creators only. }
 *         isMain: { type: boolean, description: Admins and creators only; requires isPinned. }
 *     ReplacePost:
 *       type: object
 *       required: [title]
 *       properties:
 *         title: { type: string, maxLength: 140 }
 *         body: { type: string, maxLength: 10000 }
 *         tags:
 *           type: array
 *           items: { type: string }
 *         commentsDisabled: { type: boolean, default: false }
 *         questionState: { type: string, enum: [unsolved, solved] }
 *         isPinned: { type: boolean, description: Admins and creators only. }
 *         isMain: { type: boolean, description: Admins and creators only; requires isPinned. }
 *     ApiError:
 *       type: object
 *       properties:
 *         error: { type: string }
 */

/**
 * @swagger
 * /api/posts:
 *   get:
 *     summary: List forum posts
 *     tags: [Posts]
 *     parameters:
 *       - in: query
 *         name: sort
 *         schema: { type: string, enum: [latest, votes, active], default: latest }
 *     responses:
 *       200:
 *         description: The current feed (up to 100 posts).
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items: { $ref: '#/components/schemas/ApiPost' }
 *   post:
 *     summary: Create a forum post as the signed-in user
 *     description: The author is taken from the session cookie. An author ID in the body is ignored.
 *     tags: [Posts]
 *     security:
 *       - sessionCookie: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreatePost' }
 *     responses:
 *       201:
 *         description: Post created.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiPost' }
 *       400:
 *         description: Invalid post input.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiError' }
 *       401:
 *         description: Sign-in required.
 */
router.get('/api/posts', async (req, res) => {
  const allowedSorts = new Set(['latest', 'votes', 'active']);
  const sort = allowedSorts.has(req.query.sort) ? req.query.sort : 'latest';
  const posts = await findIndexPosts(sort);
  await addAuthorRoles(posts);
  res.json(posts.map(publicPost));
});

router.post('/api/posts', requireApiAuth, async (req, res) => {
  const moderator = isModerator(req.currentUser);
  const parsed = validateApiPostInput(req.body, { create: true, moderator });
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const post = await Post.create({
    ...parsed.data,
    author: req.currentUser._id,
    authorName: req.currentUser.username,
  });
  post.authorRole = req.currentUser.role;
  res.status(201).json(publicPost(post));
});

/**
 * @swagger
 * /api/posts/{id}:
 *   get:
 *     summary: Get a forum post
 *     tags: [Posts]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: '^[a-fA-F0-9]{24}$' }
 *     responses:
 *       200:
 *         description: Post details.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiPost' }
 *       404:
 *         description: Post not found.
 *   put:
 *     summary: Replace the editable fields of a forum post
 *     description: Only the author or an admin/creator may update a post. Author identity is never accepted from the request.
 *     tags: [Posts]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: '^[a-fA-F0-9]{24}$' }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ReplacePost' }
 *     responses:
 *       200:
 *         description: Post updated.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ApiPost' }
 *       400:
 *         description: Invalid post input.
 *       401:
 *         description: Sign-in required.
 *       403:
 *         description: The signed-in user cannot update this post.
 *       404:
 *         description: Post not found.
 *   delete:
 *     summary: Delete a forum post
 *     description: Only the author or an admin/creator may delete a post. Its post comments and reports are also removed.
 *     tags: [Posts]
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, pattern: '^[a-fA-F0-9]{24}$' }
 *     responses:
 *       204:
 *         description: Post and associated comments/reports deleted.
 *       401:
 *         description: Sign-in required.
 *       403:
 *         description: The signed-in user cannot delete this post.
 *       404:
 *         description: Post not found.
 */
router.get('/api/posts/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Post not found.' });
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  await addAuthorRoles([post]);
  res.json(publicPost(post));
});

router.put('/api/posts/:id', requireApiAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Post not found.' });
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.author.toString() !== req.currentUser._id.toString() && !isModerator(req.currentUser)) {
    return res.status(403).json({ error: 'You can only edit your own posts.' });
  }

  const moderator = isModerator(req.currentUser);
  const parsed = validateApiPostInput(req.body, { moderator });
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const { title, body, tags, commentsDisabled, questionState, isPinned, isMain } = parsed.data;
  Object.assign(post, { title, body, tags, commentsDisabled });
  if (post.postType === 'question') post.questionState = questionState || 'unsolved';
  if (moderator) {
    if (isPinned !== undefined) post.isPinned = isPinned;
    if (isMain !== undefined) post.isMain = isMain;
    if (!post.isPinned) post.isMain = false;
  }
  post.editedAt = new Date();
  await post.save();
  post.authorRole = (await User.findById(post.author).select('role').lean())?.role || 'user';
  res.json(publicPost(post));
});

router.delete('/api/posts/:id', requireApiAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Post not found.' });
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.author.toString() !== req.currentUser._id.toString() && !isModerator(req.currentUser)) {
    return res.status(403).json({ error: 'You can only delete your own posts.' });
  }
  await Comment.deleteMany({ post: post._id });
  await Report.deleteMany({ post: post._id });
  await post.deleteOne();
  res.status(204).end();
});





router.get('/posts/new', requireAuth, async (req, res) => {
  res.render('new-post', { error: null, title: '', body: '', tagsInput: '', selectedType: 'discussion', pollQuestion: '', pollOptions: [] });
});

router.post('/posts', requireAuth, async (req, res) => {
  const title = (req.body.title || '').trim();
  const body = (req.body.body || '').trim();
  const { tags, invalid: invalidTags } = parseTags(req.body.tags);
  const postType = ['discussion', 'poll', 'question'].includes(req.body.postType) ? req.body.postType : 'discussion';
  const commentsDisabled = req.body.commentsDisabled === 'on';
  const pollQuestion = (req.body.pollQuestion || '').trim();
  const parsedPoll = parsePollOptions(req.body.pollOptions);
  const pollOptions = parsedPoll.values;
  const options = parsedPoll.options;
  if (invalidTags.length) {
    return res.status(400).render('new-post', { error: `Unsupported tag: ${invalidTags[0]}`, title, body, tagsInput: req.body.tags || '', selectedType: postType, pollQuestion, pollOptions, commentsDisabled, isPinned: req.body.isPinned === 'on', isMain: req.body.isMain === 'on' });
  }
  if (postType === 'poll' && !parsedPoll.valid) {
    return res.status(400).render('new-post', { error: 'A poll needs between 2 and 8 non-empty options.', title, body, tagsInput: req.body.tags || '', selectedType: postType, pollQuestion, pollOptions, commentsDisabled, isPinned: req.body.isPinned === 'on', isMain: req.body.isMain === 'on' });
  }


  if (!title) {
    return res.render('new-post', {
      error: 'A title is required',
      title, body,
      tagsInput: req.body.tags || '',
      selectedType: postType,
      pollQuestion,
      pollOptions,
      commentsDisabled,
      isPinned: req.body.isPinned === 'on',
      isMain: req.body.isMain === 'on',
    });
  }

  const post = await Post.create({
    title,
    body,
    tags,
    author: req.session.user.id,
    authorName: req.session.user.username,
    postType,
    ...(postType === 'question' ? { questionState: 'unsolved' } : {}),
    ...(isModerator(req.currentUser) ? { isPinned: req.body.isPinned === 'on', isMain: req.body.isPinned === 'on' && req.body.isMain === 'on' } : {}),
    commentsDisabled,
    ...(postType === 'poll' ? { poll: { question: pollQuestion.slice(0, 200), options } } : {}),
  });

  res.redirect(`/posts/${post._id}`);
});

router.get('/posts/:id', async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).render('404');

    const comments = await Comment.find({ post: post._id }).sort({ createdAt: 1 });
    const accounts = await User.find({ _id: { $in: [...new Set(comments.map((comment) => comment.author.toString()))] } }).select('_id role').lean();
    const roles = new Map(accounts.map((account) => [account._id.toString(), account.role]));
    comments.forEach((comment) => { comment.authorRole = roles.get(comment.author.toString()) || 'user'; });
    const authorAccount = await User.findById(post.author).select('role').lean();
    post.authorRole = authorAccount?.role || 'user';
    const reports = isModerator(req.currentUser) ? await Report.find({ status: 'open' }).sort({ createdAt: -1 }).limit(10).lean() : [];
    res.render('post', { post, comments, reports, error: null, canModerate: isModerator(req.currentUser) });
  } catch (err) {
    res.status(404).render('404');
  }
});

router.post('/posts/:id/comments', requireAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).render('404');
    if (post.commentsDisabled) return res.status(403).send('comments are disabled for this post');

    const body = (req.body.body || '').trim();

    if (!body) {
      const comments = await Comment.find({ post: post._id }).sort({ createdAt: 1 });
      return res.render('post', { post, comments, error: 'Comment cannot be empty', canModerate: isModerator(req.currentUser) });
    }

    const newComment = await Comment.create({
      post: post._id,
      body,
      author: req.session.user.id,
      authorName: req.session.user.username,
    });

    post.commentCount += 1;
    post.lastActivityAt = new Date();
    await post.save();

    
    if (post.author.toString() !== req.session.user.id) {
      await Notification.create({
        recipient: post.author,
        type: 'comment',
        post: post._id,
        postTitle: post.title,
        comment: newComment._id,
        actorName: req.session.user.username,
        message: `@${req.session.user.username} commented on "${post.title}"`,
        link: `/posts/${post._id}#comment-${newComment._id}`,
      });
    }

    res.redirect(`/posts/${post._id}#comment-${newComment._id}`);
  } catch (err) {
    res.status(404).render('404');
  }
});

router.get('/posts/:id/edit', requireAuth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).render('404');
  if (post.author.toString() !== req.session.user.id && !isModerator(req.currentUser)) {
    return res.status(403).send('You can only edit your own posts');
  }
  res.render('edit-post', { post, error: null, tagsInput: post.tags.join(',') });
});

router.post('/posts/:id/edit', requireAuth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).render('404');
  if (post.author.toString() !== req.session.user.id && !isModerator(req.currentUser)) {
    return res.status(403).send('You can only edit your own posts');
  }

  const title = (req.body.title || '').trim();
  const body = (req.body.body || '').trim();
  const { tags, invalid: invalidTags } = parseTags(req.body.tags);
  post.title = title;
  post.body = body;
  post.commentsDisabled = req.body.commentsDisabled === 'on';
  if (post.postType === 'question' && ['solved', 'unsolved'].includes(req.body.questionState)) post.questionState = req.body.questionState;
  if (isModerator(req.currentUser)) {
    post.isPinned = req.body.isPinned === 'on';
    post.isMain = post.isPinned && req.body.isMain === 'on';
  }

  if (invalidTags.length) {
    return res.status(400).render('edit-post', { post, error: `Unsupported tag: ${invalidTags[0]}`, tagsInput: req.body.tags || '' });
  }

  if (!title) {
    return res.render('edit-post', { post, error: 'A title is required', tagsInput: req.body.tags || '' });
  }

  post.tags = tags;
  post.editedAt = new Date();
  await post.save();

  res.redirect(`/posts/${post._id}`);
});

router.post('/posts/:id/delete', requireAuth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) return res.status(404).render('404');
  if (post.author.toString() !== req.session.user.id && !isModerator(req.currentUser)) {
    return res.status(403).send('You can only delete your own posts');
  }

  await Comment.deleteMany({ post: post._id });
  await Report.deleteMany({ post: post._id });
  await post.deleteOne();

  res.redirect('/');
});

router.post('/posts/:id/poll/vote', requireAuth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post || post.postType !== 'poll' || !post.poll?.options?.length) return res.status(404).render('404');
  const removingVote = req.body.action === 'remove';
  const index = removingVote ? -1 : Number.parseInt(req.body.option, 10);
  if (!removingVote && (!Number.isInteger(index) || index < 0 || index >= post.poll.options.length)) {
    return res.status(400).send('Choose a valid option');
  }
  const previousIndex = post.poll.options.findIndex((option) => option.votes.some((id) => id.toString() === req.currentUser._id.toString()));
  if (removingVote && previousIndex < 0) return res.redirect(req.get('Referer') || `/posts/${post._id}`);
  await Post.updateOne({ _id: post._id, 'poll.options.1': { $exists: true } }, [{
    $set: { 'poll.options': {
      $map: {
        input: { $range: [0, { $size: '$poll.options' }] },
        as: 'optionIndex',
        in: {
          $let: {
            vars: { option: { $arrayElemAt: ['$poll.options', '$$optionIndex'] } },
            in: { $mergeObjects: ['$$option', { votes: { $concatArrays: [
              { $filter: { input: '$$option.votes', as: 'voter', cond: { $ne: ['$$voter', req.currentUser._id] } } },
              { $cond: [{ $and: [{ $eq: ['$$optionIndex', index] }, { $eq: [removingVote, false] }] }, [req.currentUser._id], []] },
            ] } }] },
          },
        },
      },
    } },
  }]);
  if (!removingVote && previousIndex !== index) {
    await PostVoteEvent.create({ post: post._id, user: req.currentUser._id, source: 'poll', direction: 'poll' })
      .catch((error) => console.error('Unable to record poll vote activity:', error.message));
  }
  res.redirect(req.get('Referer') || `/posts/${post._id}`);
});

router.get('/posts/:postId/comments/:commentId/edit', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.postId) || !mongoose.isValidObjectId(req.params.commentId)) {
    return res.status(404).render('404');
  }
  const post = await Post.findById(req.params.postId);
  const comment = await Comment.findOne({ _id: req.params.commentId, post: req.params.postId });
  if (!post || !comment) return res.status(404).render('404');
  if (comment.author.toString() !== req.session.user.id) {
    return res.status(403).send('You can only edit your own comments');
  }
  res.render('edit-comment', { post, comment, error: null });
});

router.post('/posts/:postId/comments/:commentId/edit', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.postId) || !mongoose.isValidObjectId(req.params.commentId)) {
    return res.status(404).render('404');
  }
  const post = await Post.findById(req.params.postId);
  const comment = await Comment.findOne({ _id: req.params.commentId, post: req.params.postId });
  if (!post || !comment) return res.status(404).render('404');
  if (comment.author.toString() !== req.session.user.id) {
    return res.status(403).send('You can only edit your own comments');
  }

  const body = (req.body.body || '').trim();
  if (!body) {
    return res.render('edit-comment', { post, comment, error: 'Comment cannot be empty' });
  }

  comment.body = body;
  comment.editedAt = new Date();
  await comment.save();

  res.redirect(`/posts/${post._id}`);
});

router.post('/posts/:postId/comments/:commentId/delete', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.postId) || !mongoose.isValidObjectId(req.params.commentId)) {
    return res.status(404).render('404');
  }
  const post = await Post.findById(req.params.postId);
  const comment = await Comment.findOne({ _id: req.params.commentId, post: req.params.postId });
  if (!post || !comment) return res.status(404).render('404');
  if (comment.author.toString() !== req.session.user.id && !isModerator(req.currentUser)) {
    return res.status(403).send('You cannot delete this comment');
  }

  await comment.deleteOne();
  post.commentCount = Math.max(0, post.commentCount - 1);
  await post.save();

  res.redirect(`/posts/${post._id}`);
});

module.exports = router;
