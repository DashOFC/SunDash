const crypto = require("crypto");
const { get, del } = require("@vercel/blob");

function validAdmin(req) {
  const secret = process.env.SUNDASH_HOST_PASSWORD;
  if (!secret) return false;
  const cookie = String(req.headers.cookie || "").split(";").map(v => v.trim()).find(v => v.startsWith("sundash_admin="));
  if (!cookie) return false;
  const token = decodeURIComponent(cookie.slice("sundash_admin=".length));
  const [issued, signature] = token.split(".");
  if (!/^\\d+$/.test(issued || "") || !signature) return false;
  const age = Date.now() - Number(issued);
  if (age < 0 || age > 8 * 60 * 60 * 1000) return false;
  const expected = crypto.createHmac("sha256", secret).update(issued).digest("hex");
  const a = Buffer.from(signature), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  if (!validAdmin(req)) return res.status(401).json({ error: "Apenas o Host pode remover mods." });
  const id = String((req.body && req.body.id) || "");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({ error: "Identificador de mod inválido." });
  const metaPath = "mods/meta/" + id + ".json";
  try {
    const metadata = await get(metaPath, { access: "private", token: process.env.BLOB_READ_WRITE_TOKEN, useCache: false });
    if (!metadata || !metadata.stream) return res.status(404).json({ error: "Mod não encontrado." });
    const record = await new Response(metadata.stream).json();
    const paths = [metaPath];
    if (typeof record.filePath === "string" && record.filePath.startsWith("mods/files/") && !record.filePath.includes("..")) paths.push(record.filePath);
    await del(paths, { token: process.env.BLOB_READ_WRITE_TOKEN });
    return res.status(200).json({ ok: true, id });
  } catch (error) {
    console.error("Mod deletion error", error);
    return res.status(503).json({ error: "Não foi possível remover o mod do armazenamento." });
  }
};
