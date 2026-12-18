// Converts a DB row to the JSON shape sent to clients (never leaks emails / hashes).
const articleToJSON = (a) => ({
  id: a.id,
  title: a.title,
  content: a.content,
  status: a.status,
  rejectionReason: a.rejectionReason,
  author: a.author ? { id: a.author.id, name: a.author.name } : { id: a.authorId },
  createdAt: a.createdAt,
  updatedAt: a.updatedAt,
  reviewedAt: a.reviewedAt,
  publishedAt: a.publishedAt,
});

const userToJSON = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

module.exports = { articleToJSON, userToJSON };
