const { list, get } = require("@vercel/blob");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const blobs = [];
    let cursor;
    // Read every page (up to 5,000 records) instead of silently stopping at page one.
    for (let page = 0; page < 10; page++) {
      const result = await list({
        prefix: "mods/meta/",
        limit: 500,
        ...(cursor ? { cursor } : {}),
        token: process.env.BLOB_READ_WRITE_TOKEN
      });
      blobs.push(...(result.blobs || []));
      if (!result.cursor || result.cursor === cursor) break;
      cursor = result.cursor;
    }

    const records = await Promise.allSettled((blobs || []).map(async blob => {
      if (!blob || !blob.pathname || !blob.pathname.startsWith("mods/meta/")) return null;
      const file = await get(blob.pathname, {
        access: "private",
        token: process.env.BLOB_READ_WRITE_TOKEN,
        useCache: false
      });
      if (!file || file.statusCode !== 200 || !file.stream) return null;
      const record = await new Response(file.stream).json();
      if (!record || typeof record.id !== "string" || !record.id ||
          typeof record.filePath !== "string" || !record.filePath.startsWith("mods/files/") ||
          record.filePath.includes("..")) return null;
      return record;
    }));

    const failed = records.filter(item => item.status === "rejected").length;
    const ordered = records
      .filter(item => item.status === "fulfilled" && item.value)
      .map(item => item.value)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    const seenFiles = new Set();
    const uniqueItems = ordered.filter(item => {
      const key = String(item.filePath || item.id);
      if (seenFiles.has(key)) return false;
      seenFiles.add(key);
      return true;
    });

    const mods = uniqueItems.map(record => {
      const { id, name, detail, version, kind, fileName, platforms, required, size, createdAt } = record;
      const savedPlatforms = Array.isArray(platforms) ? platforms.filter(value => ["android","windows"].includes(value)) : [];
      // Legacy publications are considered compatible with both platforms.
      // An explicit Host/Admin edit is preserved afterwards.
      const effectivePlatforms = record.platformsExplicitlySet === true && savedPlatforms.length
        ? savedPlatforms
        : ["android","windows"];
      return { id, name, detail, version, kind, fileName, required: required === true,
        platforms: effectivePlatforms, size, createdAt };
    });

    return res.status(200).json({ mods, warnings: failed });
  } catch (error) {
    console.error("Could not list mods", error);
    return res.status(503).json({
      error: "Não foi possível consultar a biblioteca de mods. Verifique a conexão e o armazenamento do catálogo."
    });
  }
};
