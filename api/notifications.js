const crypto = require("crypto");
const { requireRole, identity } = require("./_auth");
const { put, list, get, del } = require("@vercel/blob");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) return res.status(503).json({ error: "Armazenamento de notificações não configurado." });

  if (req.method === "POST") {
    const role = requireRole(req, ["admin", "host"]);
    if (!role) return res.status(403).json({ error: "Somente o Admin ou o Host pode publicar notificações." });
    const title = String((req.body && req.body.title) || "").trim();
    const message = String((req.body && req.body.message) || "").trim();
    if (title.length < 3 || title.length > 90) return res.status(400).json({ error: "O título deve ter entre 3 e 90 caracteres." });
    if (message.length < 2 || message.length > 1800) return res.status(400).json({ error: "A mensagem deve ter entre 2 e 1.800 caracteres." });
    try {
      const item = {
        id: crypto.randomUUID(),
        title,
        message,
        authorRole: role,
        author: role === "host" ? "HOST" : "ADMINISTRADOR " + identity(req).toUpperCase(),
        createdAt: new Date().toISOString()
      };
      await put("notifications/items/" + item.id + ".json", JSON.stringify(item), {
        access: "private", addRandomSuffix: false, contentType: "application/json",
        token, allowOverwrite: false
      });
      return res.status(201).json({ ok: true, notification: item });
    } catch (error) {
      console.error("Could not publish SunDash notification", error);
      return res.status(503).json({ error: "Não foi possível publicar a notificação agora." });
    }
  }

  if (req.method === "DELETE") {
    const role = requireRole(req, ["admin", "host"]);
    if (!role) return res.status(403).json({ error: "Somente o Admin ou o Host pode apagar notificações." });
    const id = String((req.body && req.body.id) || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Notificação inválida." });
    try {
      const pathname = "notifications/items/" + id + ".json";
      const result = await list({ prefix: pathname, limit: 10, token });
      const blob = (result.blobs || []).find(item => item.pathname === pathname);
      if (!blob) return res.status(404).json({ error: "Essa notificação não existe mais." });
      await del(blob.url, { token });
      return res.status(200).json({ ok: true, id });
    } catch (error) {
      console.error("Could not delete SunDash notification", error);
      return res.status(503).json({ error: "Não foi possível apagar a notificação agora." });
    }
  }
  if (req.method === "GET") {
    try {
      const result = await list({ prefix: "notifications/items/", limit: 1000, token });
      const entries = await Promise.all((result.blobs || []).map(async blob => {
        const file = await get(blob.pathname, { access: "private", token, useCache: false });
        if (!file || !file.stream) return null;
        const item = await new Response(file.stream).json();
        if (!item || typeof item.id !== "string" || typeof item.title !== "string" || typeof item.message !== "string") return null;
        return { id: item.id, title: item.title, message: item.message, authorRole: item.authorRole, author: item.author, createdAt: item.createdAt };
      }));
      const notifications = entries.filter(Boolean).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return res.status(200).json({ notifications });
    } catch (error) {
      console.error("Could not load SunDash notifications", error);
      return res.status(503).json({ error: "Não foi possível carregar as notificações." });
    }
  }

  res.setHeader("Allow", "GET, POST, DELETE");
  return res.status(405).json({ error: "Method not allowed" });
};
