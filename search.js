// Vercel Function: proxies Brave Search so the API key never reaches the browser.
// Requires the environment variable BRAVE_KEY (Vercel > Settings > Environment Variables).
export default async function handler(req, res) {
  const q = String(req.query.q || "").slice(0, 300).trim();
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "s-maxage=300");
  if (!process.env.BRAVE_KEY) return res.status(500).json({ error: { message: "BRAVE_KEY is not set in Vercel" } });
  if (q.length < 2) return res.status(400).json({ error: { message: "Missing q" } });
  try {
    const r = await fetch("https://api.search.brave.com/res/v1/web/search?count=20&q=" + encodeURIComponent(q), {
      headers: { "X-Subscription-Token": process.env.BRAVE_KEY, Accept: "application/json" }
    });
    res.status(r.status).send(await r.text());
  } catch (e) {
    res.status(502).json({ error: { message: e.message } });
  }
}
