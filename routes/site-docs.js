/**
 * @swagger
 * tags:
 *   - name: Pages
 *     description: Server-rendered forum pages and browser form submissions.
 *   - name: Authentication
 *     description: Browser registration, sign-in, and sign-out.
 *   - name: Notifications
 *     description: The signed-in user's rendered notification inbox and actions.
 *   - name: Profiles
 *     description: User profile pages, settings, and profile comments.
 *   - name: Moderation
 *     description: Reports and creator account management.
 *
 * /:
 *   get:
 *     summary: Browse the forum home page
 *     tags: [Pages]
 *     responses:
 *       '200': { description: Rendered forum home page, content type text/html }
 * /search:
 *   get:
 *     summary: Search forum posts
 *     tags: [Pages]
 *     parameters:
 *       - { in: query, name: q, schema: { type: string }, description: Text to match in post titles and bodies. }
 *       - { in: query, name: tags, schema: { type: array, items: { type: string } }, style: form, explode: true }
 *       - { in: query, name: tag, schema: { type: string }, description: Additional tag filter. }
 *       - { in: query, name: users, schema: { type: string }, description: Comma-separated usernames. }
 *       - { in: query, name: sort, schema: { type: string, enum: [latest, votes, active] } }
 *     responses:
 *       '200': { description: Rendered search results, content type text/html }
 * /register:
 *   get:
 *     summary: Show registration page
 *     tags: [Authentication]
 *     responses:
 *       '200': { description: Rendered registration page, content type text/html }
 *   post:
 *     summary: Register an account
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *             required: [username, password]
 *             properties:
 *               username: { type: string, minLength: 3 }
 *               password: { type: string, format: password, minLength: 6 }
 *     responses:
 *       '302': { description: Account created; redirects to the home page. }
 *       '200': { description: Registration page rendered again with a validation or duplicate-name error, content type text/html }
 * /login:
 *   get:
 *     summary: Show sign-in page
 *     tags: [Authentication]
 *     responses:
 *       '200': { description: Rendered sign-in page, content type text/html }
 *   post:
 *     summary: Sign in
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *             required: [username, password]
 *             properties:
 *               username: { type: string }
 *               password: { type: string, format: password }
 *     responses:
 *       '302': { description: Signed in; redirects to the home page and sets the session cookie. }
 *       '200': { description: Sign-in page rendered again on invalid credentials, content type text/html }
 * /logout:
 *   post:
 *     summary: Sign out
 *     tags: [Authentication]
 *     security: [{ sessionCookie: [] }]
 *     responses:
 *       '302': { description: Session destroyed; redirects to the home page. }
 * /notifications:
 *   get:
 *     summary: View your notifications
 *     tags: [Notifications]
 *     security: [{ sessionCookie: [] }]
 *     responses:
 *       '200': { description: Rendered notification inbox, content type text/html }
 *       '302': { description: Sign-in required; redirects to the login page. }
 * /notifications/{id}/read:
 *   post:
 *     summary: Mark a notification as read
 *     tags: [Notifications]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, pattern: '^[a-fA-F0-9]{24}$' } }
 *     responses:
 *       '302': { description: Redirects to the notification link, or the home page if it is missing or belongs to another user. }
 * /notifications/read-all:
 *   post:
 *     summary: Mark all your notifications as read
 *     tags: [Notifications]
 *     security: [{ sessionCookie: [] }]
 *     responses:
 *       '302': { description: Notifications updated; redirects to the home page. }
 * /notifications/clear-all:
 *   post:
 *     summary: Clear all your notifications
 *     tags: [Notifications]
 *     security: [{ sessionCookie: [] }]
 *     responses:
 *       '302': { description: Notifications deleted; redirects to the home page. }
 * /posts/{id}/vote:
 *   post:
 *     summary: Vote on a post
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, required: [value], properties: { value: { type: integer, enum: [-1, 1] } } }
 *     responses:
 *       '302': { description: Vote recorded or toggled; redirects to the referrer or home page. }
 *       '400': { description: Vote value must be 1 or -1. }
 *       '404': { description: Post not found, rendered as HTML. }
 * /posts/new:
 *   get:
 *     summary: Show the new post form
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     responses:
 *       '200': { description: Rendered post form, content type text/html }
 *       '302': { description: Sign-in required; redirects to the login page. }
 * /posts:
 *   post:
 *     summary: Create a post
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *             required: [title]
 *             properties:
 *               title: { type: string }
 *               body: { type: string }
 *               tags: { type: string, description: Comma-separated tags. }
 *               postType: { type: string, enum: [discussion, question, poll] }
 *               commentsDisabled: { type: string, enum: [on] }
 *               pollQuestion: { type: string, maxLength: 200 }
 *               pollOptions: { type: string, description: Poll choices; 2 to 8 non-empty options are required for polls. }
 *               isPinned: { type: string, enum: [on], description: Honored for moderators only. }
 *               isMain: { type: string, enum: [on], description: Honored for moderators only. }
 *     responses:
 *       '302': { description: Post created and redirects to the post page; sign-in required redirects to login. }
 *       '400': { description: Invalid tags or poll options; renders the form as HTML. }
 * /posts/{id}:
 *   get:
 *     summary: View a post and its comments
 *     tags: [Pages]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       '200': { description: Rendered post page, content type text/html }
 *       '404': { description: Post not found; rendered as HTML. }
 * /posts/{id}/comments:
 *   post:
 *     summary: Add a comment to a post
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, required: [body], properties: { body: { type: string, minLength: 1 } } }
 *     responses:
 *       '302': { description: Comment added; redirects to it on the post page. }
 *       '403': { description: Comments are disabled for this post. }
 *       '404': { description: Post not found; rendered as HTML. }
 * /posts/{id}/edit:
 *   get:
 *     summary: Show the post edit form
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       '200': { description: Rendered edit form, content type text/html; author or moderator only. }
 *       '302': { description: Sign-in required; redirects to login. }
 *       '403': { description: Only the author or a moderator can edit this post. }
 *       '404': { description: Post not found; rendered as HTML. }
 *   post:
 *     summary: Update a post
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *             required: [title]
 *             properties:
 *               title: { type: string }
 *               body: { type: string }
 *               tags: { type: string }
 *               commentsDisabled: { type: string, enum: [on] }
 *               questionState: { type: string, enum: [solved, unsolved] }
 *               isPinned: { type: string, enum: [on], description: Moderators only. }
 *               isMain: { type: string, enum: [on], description: Moderators only. }
 *     responses:
 *       '302': { description: Updated; redirects to the post page. }
 *       '400': { description: Invalid title or tag; renders the edit page. }
 *       '403': { description: Only the author or a moderator can edit this post. }
 *       '404': { description: Post not found; rendered as HTML. }
 * /posts/{id}/delete:
 *   post:
 *     summary: Delete a post
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       '302': { description: Post and its comments and reports deleted; redirects home. }
 *       '403': { description: Only the author or a moderator can delete this post. }
 *       '404': { description: Post not found; rendered as HTML. }
 * /posts/{id}/poll/vote:
 *   post:
 *     summary: Vote in a post poll
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, properties: { option: { type: integer, minimum: 0 }, action: { type: string, enum: [remove] } } }
 *     responses:
 *       '302': { description: Poll vote recorded or removed; redirects to the referrer or post page. }
 *       '400': { description: Invalid poll option. }
 *       '404': { description: Poll not found; rendered as HTML. }
 * /posts/{postId}/comments/{commentId}/edit:
 *   get:
 *     summary: Show the post comment edit form
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: postId, required: true, schema: { type: string } }
 *       - { in: path, name: commentId, required: true, schema: { type: string } }
 *     responses:
 *       '200': { description: Rendered edit form, content type text/html; comment author only. }
 *       '403': { description: Only the comment author can edit it. }
 *       '404': { description: Post or comment not found; rendered as HTML. }
 *   post:
 *     summary: Edit a post comment
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: postId, required: true, schema: { type: string } }
 *       - { in: path, name: commentId, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, required: [body], properties: { body: { type: string, minLength: 1 } } }
 *     responses:
 *       '302': { description: Comment updated; redirects to the post page. }
 *       '403': { description: Only the comment author can edit it. }
 *       '404': { description: Post or comment not found; rendered as HTML. }
 * /posts/{postId}/comments/{commentId}/delete:
 *   post:
 *     summary: Delete a post comment
 *     tags: [Pages]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: postId, required: true, schema: { type: string } }
 *       - { in: path, name: commentId, required: true, schema: { type: string } }
 *     responses:
 *       '302': { description: Comment deleted; redirects to the post page. }
 *       '403': { description: Only the author or a moderator can delete this comment. }
 *       '404': { description: Post or comment not found; rendered as HTML. }
 * /users/{id}:
 *   get:
 *     summary: View a user profile
 *     tags: [Profiles]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       '200': { description: Rendered profile page and visible activity, content type text/html }
 *       '404': { description: Profile not found; rendered as HTML. }
 * /users/{id}/settings:
 *   post:
 *     summary: Update your profile visibility settings
 *     tags: [Profiles]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema:
 *             type: object
 *             properties:
 *               postsCreated: { type: string, enum: [on] }
 *               postsUpvoted: { type: string, enum: [on] }
 *               comments: { type: string, enum: [on] }
 *               allowComments: { type: string, enum: [on] }
 *               allowAiGathering: { type: string, enum: [on] }
 *     responses:
 *       '302': { description: Settings saved; redirects to the profile. }
 *       '403': { description: Users can only edit their own profile. }
 * /users/{id}/comments:
 *   post:
 *     summary: Comment on a user profile
 *     tags: [Profiles]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, required: [body], properties: { body: { type: string, minLength: 1, maxLength: 2000 } } }
 *     responses:
 *       '302': { description: Comment created; redirects to the profile comments. }
 *       '403': { description: Profile comments disabled. }
 *       '404': { description: Profile not found; rendered as HTML. }
 * /users/{id}/comments/{commentId}/edit:
 *   get:
 *     summary: Show the profile comment edit form
 *     tags: [Profiles]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: path, name: commentId, required: true, schema: { type: string } }
 *     responses:
 *       '200': { description: Rendered edit form, content type text/html; comment author only. }
 *       '403': { description: Only the comment author can edit it. }
 *       '404': { description: Profile comment not found; rendered as HTML. }
 *   post:
 *     summary: Edit a profile comment
 *     tags: [Profiles]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: path, name: commentId, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, required: [body], properties: { body: { type: string, minLength: 1, maxLength: 2000 } } }
 *     responses:
 *       '302': { description: Comment updated; redirects to the profile comments. }
 *       '400': { description: Comment must contain 1 to 2000 characters; renders HTML form. }
 *       '403': { description: Only the comment author can edit it. }
 *       '404': { description: Profile comment not found; rendered as HTML. }
 * /users/{id}/comments/{commentId}/delete:
 *   post:
 *     summary: Delete a profile comment
 *     tags: [Profiles]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *       - { in: path, name: commentId, required: true, schema: { type: string } }
 *     responses:
 *       '302': { description: Comment deleted; redirects to the profile comments. }
 *       '403': { description: Only the author or a moderator can delete this comment. }
 *       '404': { description: Profile comment not found; rendered as HTML. }
 * /posts/{id}/report:
 *   post:
 *     summary: Report a post
 *     tags: [Moderation]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, properties: { reason: { type: string, maxLength: 2000 } } }
 *     responses:
 *       '302': { description: Report submitted or invalid reason; redirects to home or the post. }
 *       '400': { description: You cannot report your own post. }
 *       '404': { description: Post not found; rendered as HTML. }
 * /reports/{id}/respond:
 *   post:
 *     summary: Respond to a post report
 *     tags: [Moderation]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, properties: { response: { type: string, maxLength: 2000 }, decision: { type: string, enum: [keep, remove] } } }
 *     responses:
 *       '302': { description: Report handled; redirects to home. }
 *       '403': { description: Admin or creator role required. }
 * /admin/reports:
 *   get:
 *     summary: View open reports
 *     tags: [Moderation]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: query, name: sort, schema: { type: string, enum: [user, post, recent] } }
 *     responses:
 *       '200': { description: Rendered report queue, content type text/html; admin or creator only. }
 *       '403': { description: Admin or creator role required. }
 * /creator/dashboard:
 *   get:
 *     summary: View creator dashboard
 *     tags: [Moderation]
 *     security: [{ sessionCookie: [] }]
 *     responses:
 *       '200': { description: Rendered creator dashboard, content type text/html. }
 *       '403': { description: Creator role required. }
 * /creator/admins:
 *   post:
 *     summary: Promote a user to admin
 *     tags: [Moderation]
 *     security: [{ sessionCookie: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/x-www-form-urlencoded:
 *           schema: { type: object, required: [username], properties: { username: { type: string } } }
 *     responses:
 *       '302': { description: User promoted; redirects to creator dashboard. }
 *       '400': { description: Creator role cannot be changed here. }
 *       '403': { description: Creator role required. }
 *       '404': { description: User not found. }
 * /creator/admins/{id}/revoke:
 *   post:
 *     summary: Revoke admin role
 *     tags: [Moderation]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string } }
 *     responses:
 *       '302': { description: Admin role revoked if the account is an admin; redirects to dashboard. }
 *       '403': { description: Creator role required. }
 *       '404': { description: Invalid account identifier; rendered as HTML. }
 * /chat:
 *   get:
 *     summary: View your chat conversations
 *     tags: [Chat]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: query, name: mode, schema: { type: string, enum: [post-assistant] } }
 *       - { in: query, name: postUrl, schema: { type: string, format: uri }, description: Optional source post URL for the post assistant. }
 *     responses:
 *       '200': { description: Rendered chat page, content type text/html }
 *       '302': { description: Sign-in required; redirects to login. }
 * /chat/{id}:
 *   get:
 *     summary: View one of your chat conversations
 *     tags: [Chat]
 *     security: [{ sessionCookie: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, pattern: '^[a-fA-F0-9]{24}$' } }
 *     responses:
 *       '200': { description: Rendered chat page, content type text/html }
 *       '302': { description: Sign-in required; redirects to login. }
 *       '404': { description: Conversation not found or not owned by the current user; rendered as HTML. }
 */

// Documentation-only source. Runtime routes remain defined in their owning modules.
module.exports = {};
