const crypto = require("crypto");

function sign(value, secret) {
  return crypto.createHmac("sha256", secret).update(value).digest("hex");
}

module.exports = (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const secret = process.env.SUNDASH_HOST_PASSWORD;
  if (!secret) return res.status(503).json({ error: "Admin authentication is not configured" });

  if (req.body && req.body.logout) {
    res.setHeader("Set-Cookie", "sundash_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");
    return res.status(200).json({ ok: true });
  }

  const supplied = String((req.body && req.body.password) || "");
  const a = Buffer.from(supplied);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const issued = String(Date.now());
  const token = issued + "." + sign(issued, secret);
  res.setHeader("Set-Cookie", "sundash_admin=" + token + "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800");
  return res.status(200).json({ ok: true });
};
