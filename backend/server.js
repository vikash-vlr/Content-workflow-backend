require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./src/config/db");

const app = express();
const origins = (process.env.CLIENT_URL || "*").split(",").map((s) => s.trim());
app.use(cors({ origin: origins.includes("*") ? true : origins }));
app.use(express.json());

app.get("/", (req, res) => res.json({ status: "ok", service: "content-workflow-api" }));
app.use("/api/auth", require("./src/routes/auth"));
app.use("/api/content", require("./src/routes/content"));

app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  if (err.name === "ValidationError") return res.status(400).json({ message: err.message });
  if (err.code === "PUBLISHED_IMMUTABLE") return res.status(403).json({ message: err.message });
  res.status(500).json({ message: "Internal server error" });
});

const PORT = process.env.PORT || 5000;
connectDB().then(() => app.listen(PORT, () => console.log(`API running on port ${PORT}`)));
