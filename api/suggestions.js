const crypto = require("crypto");
const { requireRole } = require("./_auth");
const { put, list, get } = require("@vercel/blob");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "POST") {
    const name = String((req.body && req.body.name) || "").trim();
    const text = String((req.body && req.body.text) || "").trim();
    if (name.length < 2 || name.length > 32) return res.status(400).json({ error: "Informe um nome entre 2 e 32 caracteres." });
    if (text.length < 3 || text.length > 600) return res.status(400).json({ error: "A descrição deve ter entre 3 e 600 caracteres." });
    try {
      const item = { id: crypto.randomUUID(), name, text, createdAt: new Date().toISOString() };
      await put("suggestions/" + item.id + ".json", JSON.stringify(item), {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        token: process.env.BLOB_READ_WRITE_TOKEN
      });
      return res.status(201).json({ ok: true, suggestion: item });
    } catch (error) {
      console.error("Could not save suggestion", error);
      return res.status(503).json({ error: "Não foi possível salvar agora. Tente novamente." });
    }
  }
  if (req.method === "DELETE") {
    if (requireRole(req, ["host"]) !== "host") return res.status(403).json({error:"Somente o Host pode apagar sugestões."});
    const id = String((req.body && req.body.id) || "");
    if (!/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({error:"Sugestão inválida."});
    try {
      const { del } = require("@vercel/blob");
      await del("suggestions/" + id + ".json", {token:process.env.BLOB_READ_WRITE_TOKEN});
      return res.status(200).json({ok:true});
    } catch(error) {
      console.error("Could not delete suggestion", error);
      return res.status(503).json({error:"Não foi possível apagar a sugestão."});
    }
  }
  if (req.method === "GET") {
    try {
      const result = await list({ prefix: "suggestions/", limit: 1000, token: process.env.BLOB_READ_WRITE_TOKEN });
      const items = await Promise.all((result.blobs || []).map(async blob => {
        const file = await get(blob.pathname, { access: "private", token: process.env.BLOB_READ_WRITE_TOKEN });
        if (!file || !file.stream) return null;
        return await new Response(file.stream).json();
      }));
      const suggestions = items.filter(Boolean).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return res.status(200).json({ suggestions });
    } catch (error) {
      console.error("Could not read suggestions", error);
      return res.status(503).json({ error: "Não foi possível carregar as sugestões." });
    }
  }
  res.setHeader("Allow", "GET, POST, DELETE");
  return res.status(405).json({ error: "Method not allowed" });
};
