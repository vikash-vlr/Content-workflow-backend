const router = require('express').Router();
const c = require('../controllers/articleController');
const { authenticate, authorize } = require('../middleware/auth');

// Every article API requires a valid JWT.
router.use(authenticate);

// CONTRIBUTOR
router.post('/', authorize('CONTRIBUTOR'), c.createArticle);
router.get('/mine', authorize('CONTRIBUTOR'), c.myArticles);
router.put('/:id', authorize('CONTRIBUTOR'), c.updateArticle);

// ADMIN
router.get('/review', authorize('ADMIN'), c.reviewQueue);
router.patch('/:id/approve', authorize('ADMIN'), c.approveArticle);
router.patch('/:id/reject', authorize('ADMIN'), c.rejectArticle);

// Any logged-in user (only APPROVED articles are returned)
router.get('/published', c.publishedArticles);
router.get('/:id', c.getArticle);

module.exports = router;
