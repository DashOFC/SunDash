const crypto = require("crypto");
const { put, list, get, del } = require("@vercel/blob");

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
  if (!validAdmin(req)) return res.status(401).json({ error: "Apenas o Host pode acessar os diagnósticos." });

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
