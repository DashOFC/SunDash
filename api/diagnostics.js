const crypto = require("crypto");
const { requireRole } = require("./_auth");
const { put, list, get, del } = require("@vercel/blob");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (requireRole(req, ["host"]) !== "host") return res.status(403).json({ error: "Somente o Host pode acessar os diagnósticos." });

  if (req.method === "POST") {
    const report = String((req.body && req.body.report) || "").trim();
    const device = String((req.body && req.body.device) || "Teste Android").trim().slice(0, 60) || "Teste Android";
    if (report.length < 100 || report.length > 45000) {
      return res.status(400).json({ error: "O relatório deve conter entre 100 e 45.000 caracteres." });
    }
    try {
      const item = {
        id: crypto.randomUUID(),
        device,
        report,
        sunDashVersion: (report.match(/^SunDash:\\s*(.+)$/m) || [])[1] || "",
        amongUsVersion: (report.match(/^Among Us:\\s*(.+)$/m) || [])[1] || "",
        createdAt: new Date().toISOString()
      };
      await put("diagnostics/" + item.id + ".json", JSON.stringify(item), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: "application/json",
        token: process.env.BLOB_READ_WRITE_TOKEN
      });
      return res.status(201).json({ ok: true, diagnostic: item });
    } catch (error) {
      console.error("Could not save diagnostic report", error);
      return res.status(503).json({ error: "Não foi possível salvar o relatório agora." });
    }
  }

  if (req.method === "GET") {
    try {
      const result = await list({ prefix: "diagnostics/", limit: 25, token: process.env.BLOB_READ_WRITE_TOKEN });
      const items = await Promise.all((result.blobs || []).map(async blob => {
        const file = await get(blob.pathname, { access: "private", token: process.env.BLOB_READ_WRITE_TOKEN });
        if (!file || !file.stream) return null;
        return await new Response(file.stream).json();
      }));
      const diagnostics = items.filter(Boolean).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return res.status(200).json({ diagnostics });
    } catch (error) {
      console.error("Could not read diagnostic reports", error);
      return res.status(503).json({ error: "Não foi possível carregar os diagnósticos." });
    }
  }

  if (req.method === "DELETE") {
    const id = String((req.body && req.body.id) || "");
    if (!/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({ error: "Relatório inválido." });
    try {
      await del("diagnostics/" + id + ".json", { token: process.env.BLOB_READ_WRITE_TOKEN });
      return res.status(200).json({ ok: true, id });
    } catch (error) {
      console.error("Could not delete diagnostic report", error);
      return res.status(503).json({ error: "Não foi possível apagar o relatório." });
    }
  }

  res.setHeader("Allow", "GET, POST, DELETE");
  return res.status(405).json({ error: "Method not allowed" });
};
