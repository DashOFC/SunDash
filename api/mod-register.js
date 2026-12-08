const crypto = require("crypto");
const { requireRole } = require("./_auth");
const { get, put } = require("@vercel/blob");
module.exports=async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed"});}
  if(requireRole(req, ["host"]) !== "host") return res.status(403).json({error:"Somente o Host pode publicar mods."});
  const body=req.body||{};
  const pathname=String(body.pathname||"");
  if(!pathname.startsWith("mods/files/") || pathname.includes("..")) return res.status(400).json({error:"Caminho do arquivo inválido."});
  const fileName=String(body.fileName||pathname.split("/").pop()).replace(/[^A-Za-z0-9._-]/g,"_").slice(0,120);
  const name=String(body.name||"").trim().slice(0,70);
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,115}\.(dll|zip)$/i.test(fileName) || fileName.includes("..")) return res.status(400).json({error:"Publique uma DLL ou um ZIP com nome de arquivo válido."});
  const detail=String(body.detail||"").trim().slice(0,400);
  const allowedPlatforms = ["android","windows"];
  const platforms = Array.isArray(body.platforms) ? [...new Set(body.platforms.filter(value => allowedPlatforms.includes(value)))] : ["android","windows"];
  if (!platforms.length) return res.status(400).json({error:"Selecione pelo menos uma plataforma compatível."});
  if(name.length<2 || detail.length<3) return res.status(400).json({error:"Informe nome e descrição do mod."});
  try{
    const file=await get(pathname,{access:"private",token:process.env.BLOB_READ_WRITE_TOKEN,useCache:false});
    if(!file || file.statusCode!==200) return res.status(404).json({error:"Arquivo não encontrado no armazenamento."});
    const id=crypto.randomUUID();
    const record={id,name,detail,version:String(body.version||"—").slice(0,20),kind:String(body.kind||"Mod").slice(0,40),fileName,filePath:pathname,platforms,platformsExplicitlySet:true,required:body.required===true,size:file.blob?.size||null,contentType:file.blob?.contentType||"application/octet-stream",createdAt:new Date().toISOString()};
    await put("mods/meta/"+id+".json",JSON.stringify(record),{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"application/json",token:process.env.BLOB_READ_WRITE_TOKEN});
    return res.status(201).json({ok:true,mod:{id,name:record.name,detail:record.detail,version:record.version,kind:record.kind,fileName:record.fileName,platforms:record.platforms,required:record.required,size:record.size,createdAt:record.createdAt}});
  }catch(error){console.error("Mod registration error",error);return res.status(503).json({error:"Não foi possível registrar o mod no catálogo."});}
};
