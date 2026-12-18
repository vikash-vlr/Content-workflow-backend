const { Article, User } = require('../models');
const { HttpError, asyncHandler } = require('../utils/httpError');
const { articleToJSON } = require('../utils/serialize');

const withAuthor = [{ model: User, as: 'author', attributes: ['id', 'name'] }];

function validateArticle(body) {
  const title = String(body.title || '').trim();
  const content = String(body.content || '').trim();
  if (title.length < 3 || title.length > 200)
    throw new HttpError(400, 'Title must be between 3 and 200 characters');
  if (content.length < 10) throw new HttpError(400, 'Content must be at least 10 characters');
  return { title, content };
}

// POST /api/articles   (CONTRIBUTOR) -> always saved as PENDING
const createArticle = asyncHandler(async (req, res) => {
  const { title, content } = validateArticle(req.body);
  // status is NOT read from the request body - the server decides.
  const article = await Article.create({
    title,
    content,
    status: 'PENDING',
    authorId: req.user.id,
  });
  const saved = await Article.findByPk(article.id, { include: withAuthor });
  res.status(201).json({ article: articleToJSON(saved) });
});

// GET /api/articles/mine   (CONTRIBUTOR) -> own articles with their status
const myArticles = asyncHandler(async (req, res) => {
  const articles = await Article.findAll({
    where: { authorId: req.user.id },
    include: withAuthor,
    order: [['createdAt', 'DESC']],
  });
  res.json({ articles: articles.map(articleToJSON) });
});

// GET /api/articles/published   (any logged-in user) -> APPROVED only
const publishedArticles = asyncHandler(async (_req, res) => {
  const articles = await Article.findAll({
    where: { status: 'APPROVED' },
    include: withAuthor,
    order: [['publishedAt', 'DESC']],
  });
  res.json({ articles: articles.map(articleToJSON) });
});

// GET /api/articles/review?status=PENDING|APPROVED|REJECTED|ALL   (ADMIN)
const reviewQueue = asyncHandler(async (req, res) => {
  const status = String(req.query.status || 'PENDING').toUpperCase();
  const where = {};
  if (status !== 'ALL') {
    if (!Article.STATUSES.includes(status)) throw new HttpError(400, 'Invalid status filter');
    where.status = status;
  }
  const articles = await Article.findAll({
    where,
    include: withAuthor,
    order: [['createdAt', 'ASC']],
  });
  res.json({ articles: articles.map(articleToJSON) });
});

// GET /api/articles/:id
// Business rule: an unapproved article is visible ONLY to its author and to admins.
const getArticle = asyncHandler(async (req, res) => {
  const article = await Article.findByPk(req.params.id, { include: withAuthor });
  if (!article) throw new HttpError(404, 'Article not found');

  const isOwner = article.authorId === req.user.id;
  const isAdmin = req.user.role === 'ADMIN';
  if (article.status !== 'APPROVED' && !isOwner && !isAdmin) {
    throw new HttpError(404, 'Article not found'); // 404 so existence is not leaked
  }
  res.json({ article: articleToJSON(article) });
});

// PUT /api/articles/:id   (CONTRIBUTOR, owner) -> edit & resubmit. Approved articles are locked.
const updateArticle = asyncHandler(async (req, res) => {
  const article = await Article.findByPk(req.params.id);
  if (!article || article.authorId !== req.user.id) throw new HttpError(404, 'Article not found');
  if (article.status === 'APPROVED')
    throw new HttpError(409, 'Published articles cannot be edited');

  const { title, content } = validateArticle(req.body);
  Object.assign(article, {
    title,
    content,
    status: 'PENDING', // any edit sends it back to the review queue
    rejectionReason: null,
    reviewedAt: null,
    reviewedById: null,
  });
  await article.save();
  const saved = await Article.findByPk(article.id, { include: withAuthor });
  res.json({ article: articleToJSON(saved) });
});

// PATCH /api/articles/:id/approve | /reject   (ADMIN)
const review = (decision) =>
  asyncHandler(async (req, res) => {
    const article = await Article.findByPk(req.params.id);
    if (!article) throw new HttpError(404, 'Article not found');
    if (article.status !== 'PENDING')
      throw new HttpError(409, `Article was already ${article.status.toLowerCase()}`);

    const now = new Date();
    article.reviewedAt = now;
    article.reviewedById = req.user.id;
    if (decision === 'APPROVED') {
      article.status = 'APPROVED';
      article.publishedAt = now;
      article.rejectionReason = null;
    } else {
      article.status = 'REJECTED';
      article.rejectionReason = String(req.body.reason || '').trim().slice(0, 500) || null;
    }
    await article.save();
    const saved = await Article.findByPk(article.id, { include: withAuthor });
    res.json({ article: articleToJSON(saved) });
  });

module.exports = {
  createArticle,
  myArticles,
  publishedArticles,
  reviewQueue,
  getArticle,
  updateArticle,
  approveArticle: review('APPROVED'),
  rejectArticle: review('REJECTED'),
};
