const fs = require("node:fs"),
  crypto = require("node:crypto");
const lines = [
  "PG_PASSWORD",
  "JOB_KEY",
  "REVIEW_KEY",
  "N8N_ENCRYPTION_KEY",
].map((k) => k + "=" + crypto.randomBytes(32).toString("hex"));
fs.writeFileSync(".env", lines.join("\n") + "\n", { flag: "wx", mode: 0o600 });
console.log(
  "Created .env locally. Keep it private. Run docker compose up --build -d.",
);
