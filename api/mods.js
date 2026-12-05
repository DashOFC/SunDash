const { list, get } = require("@vercel/blob");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control","no-store");
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).json({error:"Method not allowed"}); }
  try {
    const result = await list({prefix:"mods/meta/", limit:500, token:process.env.BLOB_READ_WRITE_TOKEN});
    const items = await Promise.all((result.blobs || []).map(async blob => {
      const file = await get(blob.pathname,{access:"private",token:process.env.BLOB_READ_WRITE_TOKEN});
      if (!file || !file.stream) return null;
      return await new Response(file.stream).json();
    }));
    const ordered = items.filter(Boolean).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
    const seenFiles = new Set();
    const uniqueItems = ordered.filter(item => {
      const key = String(item.filePath || item.id || "");
      if (seenFiles.has(key)) return false;
      seenFiles.add(key);
      return true;
    });
    const mods = uniqueItems.map(({id,name,detail,version,kind,fileName,size,createdAt})=>({id,name,detail,version,kind,fileName,size,createdAt}));
    return res.status(200).json({mods});
  } catch(error) {
    console.error("Could not list mods",error);
    return res.status(503).json({error:"Não foi possível carregar os mods."});
  }
};
