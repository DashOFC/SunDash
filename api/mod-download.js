const { list, get } = require("@vercel/blob");
const { Readable } = require("stream");
module.exports = async (req,res) => {
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).end(); }
  const id = String(req.query.id || "");
  if (!/^[a-f0-9-]{36}$/i.test(id)) return res.status(400).json({error:"Arquivo inválido."});
  try {
    const metaPath = "mods/meta/" + id + ".json";
    const meta = await get(metaPath,{access:"private",token:process.env.BLOB_READ_WRITE_TOKEN});
    if (!meta || !meta.stream) return res.status(404).json({error:"Mod não encontrado."});
    const record = await new Response(meta.stream).json();
    const file = await get(record.filePath,{access:"private",token:process.env.BLOB_READ_WRITE_TOKEN});
    if (!file || !file.stream) return res.status(404).json({error:"Arquivo não encontrado."});
    const safeName = String(record.fileName || "mod.bin").replace(/[\\r\\n"]/g,"_");
    res.setHeader("Content-Type",record.contentType || "application/octet-stream");
    res.setHeader("Content-Disposition",'attachment; filename="' + safeName + '"');
    res.setHeader("Cache-Control","private, no-store");
    Readable.fromWeb(file.stream).pipe(res);
  } catch(error) {
    console.error("Mod download error",error);
    return res.status(503).json({error:"Não foi possível baixar este mod."});
  }
};
