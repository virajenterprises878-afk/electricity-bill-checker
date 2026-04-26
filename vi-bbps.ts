import app from "./app.js";

const rawPort = process.env["PORT"] ?? "3001";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT: "${rawPort}"`);
}

app.listen(port, () => {
  console.log(`✅ Server listening on http://localhost:${port}`);
});
