const mongoose = require("mongoose");

const STATUSES = ["DRAFT", "SUBMITTED", "PUBLISHED", "REJECTED"];

const contentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true },
    status: { type: String, enum: STATUSES, default: "DRAFT", index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: "" },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Last line of defence: even if a route forgets to check, a document that is
// already PUBLISHED in the database can never be saved again.
contentSchema.pre("save", async function (next) {
  if (this.isNew) return next();
  const current = await this.constructor.findById(this._id).select("status").lean();
  if (current && current.status === "PUBLISHED") {
    const err = new Error("Published content cannot be modified");
    err.code = "PUBLISHED_IMMUTABLE";
    return next(err);
  }
  next();
});

// Same guard for query-style updates / deletes.
function blockOnPublished(op) {
  return async function (next) {
    const doc = await this.model.findOne(this.getFilter()).select("status").lean();
    if (doc && doc.status === "PUBLISHED" && !this.getOptions().allowPublishTransition) {
      const err = new Error("Published content cannot be modified");
      err.code = "PUBLISHED_IMMUTABLE";
      return next(err);
    }
    next();
  };
}
contentSchema.pre("findOneAndUpdate", blockOnPublished("update"));
contentSchema.pre("updateOne", blockOnPublished("update"));
contentSchema.pre("deleteOne", blockOnPublished("delete"));
contentSchema.pre("findOneAndDelete", blockOnPublished("delete"));

module.exports = mongoose.model("Content", contentSchema);
module.exports.STATUSES = STATUSES;
