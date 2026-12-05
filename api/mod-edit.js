const crypto = require("crypto");
const { get, put } = require("@vercel/blob");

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
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!validAdmin(req)) return res.status(401).json({ error: "Apenas o Host pode editar mods." });

  const body = req.body || {};
  const id = String(body.id || "");
  const name = String(body.name || "").trim().slice(0, 70);
  const kind = String(body.kind || "").trim().slice(0, 40);
  const version = String(body.version || "").trim().slice(0, 20) || "—";
  const detail = String(body.detail || "").trim().slice(0, 400);

  if (!/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({ error: "Identificador de mod inválido." });
  if (name.length < 2) return res.status(400).json({ error: "O nome precisa ter pelo menos 2 caracteres." });
  if (kind.length < 2) return res.status(400).json({ error: "Selecione o tipo do mod." });
  if (detail.length < 3) return res.status(400).json({ error: "A descrição precisa ter pelo menos 3 caracteres." });

  const metaPath = "mods/meta/" + id + ".json";
  try {
    const metadata = await get(metaPath, { access: "private", token: process.env.BLOB_READ_WRITE_TOKEN, useCache: false });
    if (!metadata || !metadata.stream) return res.status(404).json({ error: "Mod não encontrado." });
    const record = await new Response(metadata.stream).json();
    if (record.id !== id || typeof record.filePath !== "string" || !record.filePath.startsWith("mods/files/") || record.filePath.includes("..")) {
      return res.status(400).json({ error: "Os dados deste mod são inválidos." });
    }

    const updated = { ...record, name, kind, version, detail, updatedAt: new Date().toISOString() };
    await put(metaPath, JSON.stringify(updated), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      token: process.env.BLOB_READ_WRITE_TOKEN
    });

    return res.status(200).json({
      ok: true,
      mod: {
        id: updated.id,
        name: updated.name,
        detail: updated.detail,
        version: updated.version,
        kind: updated.kind,
        fileName: updated.fileName,
        size: updated.size,
        createdAt: updated.createdAt
      }
    });
  } catch (error) {
    console.error("Mod edit error", error);
    return res.status(503).json({ error: "Não foi possível salvar as alterações do mod." });
  }
};
