(() => {
  if (window.SunDashNative || document.documentElement.classList.contains("native-app")) return;
  const CURRENT_VERSION = "1.3.2";
  const RELEASE_APK = "https://github.com/DashOFC/SunDash/releases/download/latest-apk/app-debug.apk";
  fetch("/version.json?check=" + Date.now(), { cache: "no-store" })
    .then(r => { if (!r.ok) throw new Error("version unavailable"); return r.json(); })
    .then(info => {
      const compare = (a,b) => {
        const aa=String(a).split(".").map(n=>parseInt(n,10)||0), bb=String(b).split(".").map(n=>parseInt(n,10)||0);
        for(let i=0;i<Math.max(aa.length,bb.length);i++){if((aa[i]||0)!==(bb[i]||0))return (aa[i]||0)-(bb[i]||0);}
        return 0;
      };
      if(compare(info.version,CURRENT_VERSION)>0){
        const bar=document.getElementById("update-notice");
        const copy=document.getElementById("update-copy");
        const link=document.getElementById("update-download");
        if(bar && copy && link){
          copy.textContent="SunDash "+info.version+" está disponível. Atualize para continuar usando a versão mais recente.";
          link.href=info.apkUrl||RELEASE_APK;
          bar.hidden=false;
        }
      }
    }).catch(()=>{});
})();
