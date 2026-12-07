const { requireRole } = require("./_auth");
const { get, del } = require("@vercel/blob");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  if (requireRole(req, ["host"]) !== "host") return res.status(403).json({ error: "Somente o Host pode remover mods." });
  const id = String((req.body && req.body.id) || "");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({ error: "Identificador de mod inválido." });
  const metaPath = "mods/meta/" + id + ".json";
  try {
    const metadata = await get(metaPath, { access: "private", token: process.env.BLOB_READ_WRITE_TOKEN });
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
