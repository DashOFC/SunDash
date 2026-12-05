const crypto = require("crypto");
const { get, put } = require("@vercel/blob");
function validAdmin(req) {
  const secret = process.env.SUNDASH_HOST_PASSWORD;
  if (!secret) return false;
  const cookie = String(req.headers.cookie || "").split(";").map(v=>v.trim()).find(v=>v.startsWith("sundash_admin="));
  if (!cookie) return false;
  const token = decodeURIComponent(cookie.slice("sundash_admin=".length));
  const [issued, signature] = token.split(".");
  if (!/^\d+$/.test(issued || "") || !signature) return false;
  const age = Date.now()-Number(issued);
  if (age<0 || age>8*60*60*1000) return false;
  const expected=crypto.createHmac("sha256",secret).update(issued).digest("hex");
  const a=Buffer.from(signature), b=Buffer.from(expected);
  return a.length===b.length && crypto.timingSafeEqual(a,b);
}
module.exports=async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
  if(!validAdmin(req)) return res.status(401).json({error:"Apenas o Host pode publicar mods."});
  const body=req.body||{};
  const pathname=String(body.pathname||"");
  if(!pathname.startsWith("mods/files/") || pathname.includes("..")) return res.status(400).json({error:"Caminho do arquivo inválido."});
  const fileName=String(body.fileName||pathname.split("/").pop()).replace(/[^A-Za-z0-9._-]/g,"_").slice(0,120);\n  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,115}\\.dll$/i.test(fileName) || fileName.includes("..")) return res.status(400).json({error:"Publique somente uma DLL de plugin com nome de arquivo válido."});\n  const name=String(body.name||"").trim().slice(0,70);
  const detail=String(body.detail||"").trim().slice(0,400);
  if(name.length<2 || detail.length<3) return res.status(400).json({error:"Informe nome e descrição do mod."});
  try{
    const file=await get(pathname,{access:"private",token:process.env.BLOB_READ_WRITE_TOKEN,useCache:false});
    if(!file || file.statusCode!==200) return res.status(404).json({error:"Arquivo não encontrado no armazenamento."});
    const id=crypto.randomUUID();
    const record={id,name,detail,version:String(body.version||"—").slice(0,20),kind:String(body.kind||"Mod").slice(0,40),fileName,filePath:pathname,size:file.blob?.size||null,contentType:file.blob?.contentType||"application/octet-stream",createdAt:new Date().toISOString()};
    await put("mods/meta/"+id+".json",JSON.stringify(record),{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"application/json",token:process.env.BLOB_READ_WRITE_TOKEN});
    return res.status(201).json({ok:true,mod:{id,name:record.name,detail:record.detail,version:record.version,kind:record.kind,fileName:record.fileName,size:record.size,createdAt:record.createdAt}});
  }catch(error){console.error("Mod registration error",error);return res.status(503).json({error:"Não foi possível registrar o mod no catálogo."});}
};
