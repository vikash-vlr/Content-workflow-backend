const router = require("express").Router();
const mongoose = require("mongoose");
const Content = require("../models/Content");
const { protect, authorize } = require("../middleware/auth");

router.use(protect); // every content API requires a valid JWT

const validId = (req, res, next) =>
  mongoose.isValidObjectId(req.params.id) ? next() : res.status(400).json({ message: "Invalid content id" });

const IMMUTABLE_MSG = "Published content cannot be modified";

// ---------- AUTHOR ----------

// Create a draft
router.post("/", authorize("AUTHOR"), async (req, res, next) => {
  try {
    const { title, body } = req.body;
    if (!title || !body) return res.status(400).json({ message: "title and body are required" });
    const content = await Content.create({ title, body, author: req.user._id, status: "DRAFT" });
    res.status(201).json(content);
  } catch (e) { next(e); }
});

// View own content + status (read live from DB)
router.get("/mine", authorize("AUTHOR"), async (req, res, next) => {
  try {
    const items = await Content.find({ author: req.user._id }).sort({ updatedAt: -1 });
    res.json(items);
  } catch (e) { next(e); }
});

// Edit title/body (own content, DRAFT or REJECTED only; PUBLISHED always rejected)
router.put("/:id", validId, authorize("AUTHOR", "EDITOR"), async (req, res, next) => {
  try {
    const content = await Content.findById(req.params.id);
    if (!content) return res.status(404).json({ message: "Content not found" });
    if (content.status === "PUBLISHED") return res.status(403).json({ message: IMMUTABLE_MSG });
    if (req.user.role !== "AUTHOR" || String(content.author) !== String(req.user._id))
      return res.status(403).json({ message: "Only the author can edit their own content" });
    if (content.status === "SUBMITTED")
      return res.status(409).json({ message: "Content is under review and cannot be edited" });

    const { title, body } = req.body;
    if (title !== undefined) content.title = title;
    if (body !== undefined) content.body = body;
    if (content.status === "REJECTED") { content.status = "DRAFT"; content.rejectionReason = ""; }
    await content.save();
    res.json(content);
  } catch (e) { next(e); }
});

// Submit a draft for review (atomic: only DRAFT -> SUBMITTED)
router.post("/:id/submit", validId, authorize("AUTHOR"), async (req, res, next) => {
  try {
    const content = await Content.findOneAndUpdate(
      { _id: req.params.id, author: req.user._id, status: "DRAFT" },
      { status: "SUBMITTED" },
      { new: true }
    );
    if (content) return res.json(content);
    const existing = await Content.findOne({ _id: req.params.id, author: req.user._id });
    if (!existing) return res.status(404).json({ message: "Content not found" });
    if (existing.status === "PUBLISHED") return res.status(403).json({ message: IMMUTABLE_MSG });
    res.status(409).json({ message: `Only drafts can be submitted (current status: ${existing.status})` });
  } catch (e) { next(e); }
});

// Delete own non-published content
router.delete("/:id", validId, authorize("AUTHOR"), async (req, res, next) => {
  try {
    const existing = await Content.findOne({ _id: req.params.id, author: req.user._id });
    if (!existing) return res.status(404).json({ message: "Content not found" });
    if (existing.status === "PUBLISHED") return res.status(403).json({ message: IMMUTABLE_MSG });
    await Content.deleteOne({ _id: existing._id });
    res.json({ message: "Deleted" });
  } catch (e) { next(e); }
});

// ---------- EDITOR ----------

// List content for review (default SUBMITTED; ?status=ALL|PUBLISHED|REJECTED|SUBMITTED)
router.get("/", authorize("EDITOR"), async (req, res, next) => {
  try {
    const status = (req.query.status || "SUBMITTED").toUpperCase();
    const filter = status === "ALL" ? { status: { $ne: "DRAFT" } } : { status };
    const items = await Content.find(filter).populate("author", "name email").sort({ updatedAt: -1 });
    res.json(items);
  } catch (e) { next(e); }
});

async function review(req, res, next, newStatus) {
  try {
    const update = { status: newStatus, reviewedBy: req.user._id, reviewedAt: new Date() };
    if (newStatus === "PUBLISHED") { update.publishedAt = new Date(); update.rejectionReason = ""; }
    else update.rejectionReason = (req.body && req.body.reason) || "";

    // Atomic transition: only SUBMITTED content can be reviewed.
    const content = await Content.findOneAndUpdate(
      { _id: req.params.id, status: "SUBMITTED" },
      update,
      { new: true }
    );
    if (content) return res.json(content);

    const existing = await Content.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: "Content not found" });
    if (existing.status === "PUBLISHED") return res.status(403).json({ message: IMMUTABLE_MSG });
    res.status(409).json({ message: `Only submitted content can be reviewed (current status: ${existing.status})` });
  } catch (e) { next(e); }
}

router.post("/:id/publish", validId, authorize("EDITOR"), (req, res, next) => review(req, res, next, "PUBLISHED"));
router.post("/:id/reject", validId, authorize("EDITOR"), (req, res, next) => review(req, res, next, "REJECTED"));

// ---------- SHARED ----------

// Single item (author sees own; editor sees any non-draft)
router.get("/:id", validId, async (req, res, next) => {
  try {
    const content = await Content.findById(req.params.id).populate("author", "name email");
    if (!content) return res.status(404).json({ message: "Content not found" });
    const isOwner = String(content.author._id) === String(req.user._id);
    const editorCanSee = req.user.role === "EDITOR" && content.status !== "DRAFT";
    if (!isOwner && !editorCanSee) return res.status(403).json({ message: "Access denied" });
    res.json(content);
  } catch (e) { next(e); }
});

module.exports = router;
