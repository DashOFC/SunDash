const crypto = require("crypto");
const { requireRole, role, identity } = require("./_auth");
const { put, list, get, del } = require("@vercel/blob");

async function readSuggestion(id) {
  const file = await get("suggestions/" + id + ".json", { access: "private", token: process.env.BLOB_READ_WRITE_TOKEN });
  if (!file || !file.stream) return null;
  const item = await new Response(file.stream).json();
        delete item.ownerTokenHash;
        return item;
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "POST" && req.body && req.body.action === "reply") {
    const role = requireRole(req, ["admin", "host"]);
    
    const id = String(req.body.id || "");
    const message = String(req.body.message || "").trim();
    if (!/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({ error: "Sugestão inválida." });
    if (message.length < 2 || message.length > 1200) return res.status(400).json({ error: "A resposta deve ter entre 2 e 1.200 caracteres." });
    try {
      const item = await readSuggestion(id);
      if (!item) return res.status(404).json({ error: "Essa sugestão não foi encontrada." });
      const ownerToken = String(req.body.ownerToken || "");
      const ownerHash = item.ownerTokenHash || "";
      const suppliedHash = ownerToken.length >= 32 && ownerToken.length <= 160 ? crypto.createHash("sha256").update(ownerToken).digest("hex") : "";
      const ownerMatches = Boolean(ownerHash && suppliedHash && ownerHash.length === suppliedHash.length && crypto.timingSafeEqual(Buffer.from(ownerHash), Buffer.from(suppliedHash)));
      if (!role && !ownerMatches) return res.status(403).json({ error: "Somente o autor desta sugestão, o Host ou um Administrador podem responder." });
      const replyRole = role || "author";
      const reply = { id: crypto.randomUUID(), role: replyRole, author: role === "host" ? "HOST" : role === "admin" ? "ADMINISTRADOR " + identity(req).toUpperCase() : String(item.name || "Autor"), text: message, createdAt: new Date().toISOString() };
      item.replies = Array.isArray(item.replies) ? item.replies : [];
      item.replies.push(reply);
      await put("suggestions/" + id + ".json", JSON.stringify(item), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", token: process.env.BLOB_READ_WRITE_TOKEN });
      const publicItem = { ...item };
      delete publicItem.ownerTokenHash;
      return res.status(200).json({ ok: true, suggestion: publicItem, reply });
    } catch (error) {
      console.error("Could not save suggestion reply", error);
      return res.status(503).json({ error: "Não foi possível publicar a resposta agora." });
    }
  }
  if (req.method === "POST") {
    const name = String((req.body && req.body.name) || "").trim();
    const text = String((req.body && req.body.text) || "").trim();
    const category = String((req.body && req.body.category) || "community");
    if (!["community", "mod"].includes(category)) return res.status(400).json({ error: "Categoria de sugestão inválida." });
    if (name.length < 2 || name.length > 32) return res.status(400).json({ error: "Informe um nome entre 2 e 32 caracteres." });
    if (text.length < 3 || text.length > 2000) return res.status(400).json({ error: "A descrição deve ter entre 3 e 2.000 caracteres." });
    try {
      const authenticatedRole = role(req);
      const ownerToken = String((req.body && req.body.ownerToken) || "");
      if (ownerToken.length < 32 || ownerToken.length > 160) return res.status(400).json({ error: "Não foi possível validar a autoria desta sugestão. Atualize a página e tente novamente." });
      const item = { id: crypto.randomUUID(), name, text, category, ownerTokenHash: crypto.createHash("sha256").update(ownerToken).digest("hex"), ...(authenticatedRole ? { authorRole: authenticatedRole, authorName: authenticatedRole === "admin" ? identity(req) : "HOST" } : {}), createdAt: new Date().toISOString(), replies: [] };
      await put("suggestions/" + item.id + ".json", JSON.stringify(item), { access: "private", addRandomSuffix: false, contentType: "application/json", token: process.env.BLOB_READ_WRITE_TOKEN });
      return res.status(201).json({ ok: true, suggestion: item });
    } catch (error) {
      console.error("Could not save suggestion", error);
      return res.status(503).json({ error: "Não foi possível salvar agora. Tente novamente." });
    }
  }
  if (req.method === "DELETE" && req.body && req.body.action === "deleteReply") {
    const role = requireRole(req, ["admin", "host"]);
    if (!role) return res.status(403).json({ error: "Somente o Administrador ou o Host pode apagar respostas." });
    const id = String(req.body.id || "");
    const replyId = String(req.body.replyId || "");
    if (!/^[a-f0-9-]{36}$/i.test(id) || !/^[a-f0-9-]{36}$/i.test(replyId)) return res.status(400).json({ error: "Mensagem inválida." });
    try {
      const item = await readSuggestion(id);
      if (!item) return res.status(404).json({ error: "Sugestão não encontrada." });
      const replies = Array.isArray(item.replies) ? item.replies : [];
      const reply = replies.find(entry => entry.id === replyId);
      if (!reply) return res.status(404).json({ error: "Resposta não encontrada." });
      if (role !== "host" && reply.role !== "admin") return res.status(403).json({ error: "O Administrador só pode apagar as próprias respostas. O Host pode apagar respostas de ambos." });
      item.replies = replies.filter(entry => entry.id !== replyId);
      await put("suggestions/" + id + ".json", JSON.stringify(item), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", token: process.env.BLOB_READ_WRITE_TOKEN });
      return res.status(200).json({ ok: true, suggestion: item });
    } catch (error) {
      console.error("Could not delete suggestion reply", error);
      return res.status(503).json({ error: "Não foi possível apagar a resposta agora." });
    }
  }
  if (req.method === "DELETE") {
    if (requireRole(req, ["host"]) !== "host") return res.status(403).json({error:"Somente o Host pode apagar sugestões."});
    const id = String((req.body && req.body.id) || "");
    if (!/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({error:"Sugestão inválida."});
    try {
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
        const item = await new Response(file.stream).json();
        delete item.ownerTokenHash;
        return item;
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