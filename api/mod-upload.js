const crypto = require("crypto");
const { handleUpload } = require("@vercel/blob/client");
function validAdmin(req) {
  const secret = process.env.SUNDASH_HOST_PASSWORD;
  if (!secret) return false;
  const cookie = String(req.headers.cookie || "").split(";").map(v => v.trim()).find(v => v.startsWith("sundash_admin="));
  if (!cookie) return false;
  const token = decodeURIComponent(cookie.slice("sundash_admin=".length));
  const [issued, signature] = token.split(".");
  if (!/^\d+$/.test(issued || "") || !signature) return false;
  const age = Date.now() - Number(issued);
  if (age < 0 || age > 8 * 60 * 60 * 1000) return false;
  const expected = crypto.createHmac("sha256", secret).update(issued).digest("hex");
  const a = Buffer.from(signature), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({error:"Method not allowed"}); }
  if (!validAdmin(req)) return res.status(401).json({error:"Apenas o Host pode publicar mods."});
  try {
    const result = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const ext = String(pathname).toLowerCase().split(".").pop();
        if (!["dll","zip"].includes(ext)) throw new Error("Envie uma DLL de plugin ou um pacote ZIP.");
        let meta = {};
        try { meta = JSON.parse(clientPayload || "{}"); } catch {}
        return {
          allowedContentTypes: ["application/octet-stream","application/x-msdownload","application/vnd.microsoft.portable-executable","application/zip","application/x-zip-compressed","application/x-zip"],
          addRandomSuffix: true,
          maximumSizeInBytes: 100 * 1024 * 1024,
          tokenPayload: JSON.stringify({
            id: crypto.randomUUID(),
            name: String(meta.name || "").slice(0,70),
            detail: String(meta.detail || "").slice(0,400),
            version: String(meta.version || "—").slice(0,20),
            kind: String(meta.kind || "Mod").slice(0,40),
            fileName: String(meta.fileName || pathname.split("/").pop()).replace(/[^A-Za-z0-9._-]/g,"_").slice(0,120),
            platforms: Array.isArray(meta.platforms) ? meta.platforms.filter(value => ["android","windows"].includes(value)).slice(0,2) : ["android"]
          })
        };
      },

    });
    return res.status(200).json(result);
  } catch (error) {
    console.error("Mod upload error", error);
    return res.status(400).json({error:error.message || "Falha no envio do arquivo."});
  }
};
