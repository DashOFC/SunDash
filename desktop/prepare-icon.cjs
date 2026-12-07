const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const pngToIco = require("png-to-ico");

async function main() {
  const desktopDir = __dirname;
  const sourceSvg = path.resolve(desktopDir, "../icon.svg");
  const buildDir = path.join(desktopDir, "build");
  const pngPath = path.join(buildDir, "sundash-icon.png");
  const icoPath = path.join(buildDir, "icon.ico");

  if (!fs.existsSync(sourceSvg)) {
    throw new Error("A arte original icon.svg do SunDash não foi encontrada.");
  }

  fs.mkdirSync(buildDir, { recursive: true });
  await sharp(sourceSvg, { density: 384 })
    .resize(256, 256, { fit: "contain", background: "#05070c" })
    .png()
    .toFile(pngPath);

  const ico = await pngToIco(pngPath);
  fs.writeFileSync(icoPath, ico);
  console.log("Ícone original do SunDash convertido e pronto para o instalador Windows.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
