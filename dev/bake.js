/* Hornea el fondo: foto + degradado + film de color en bg-dark.jpg y bg-light.jpg,
   mas versiones verticales (-tall) para telefonos.
   node dev/bake.js   (necesita playwright) */
const {chromium}=require('playwright');const fs=require('fs');
const R=require('path').resolve(__dirname,'..')+'/';const img='data:image/jpeg;base64,'+fs.readFileSync(process.argv[2]||R+'dev/bg-photo.jpg').toString('base64');
const T={dark:{bg:'#060d16',blend:'screen',op:.5},light:{bg:'#eaeef4',blend:'multiply',op:.4}};
(async()=>{const b=await chromium.launch();
for(const [k,t] of Object.entries(T)) for(const [sfx,vp] of [['',{width:1760,height:990}],['-tall',{width:720,height:1560}]]){
 const p=await b.newPage({viewport:vp});
 await p.setContent(`<style>*{margin:0}html,body{height:100%;background:${t.bg}}
 .a{position:fixed;inset:0;background-image:linear-gradient(to bottom,color-mix(in srgb,${t.bg} 55%,transparent),color-mix(in srgb,${t.bg} 76%,transparent) 55%,color-mix(in srgb,${t.bg} 93%,transparent)),url(${img});background-size:cover,cover;background-position:center}
 .f{position:fixed;inset:-25%;background:
  radial-gradient(circle at 22% 28%,color-mix(in srgb,#ff3d9a 50%,transparent),transparent 40%),
  radial-gradient(circle at 78% 22%,color-mix(in srgb,#ff8a3d 46%,transparent),transparent 38%),
  radial-gradient(circle at 64% 78%,color-mix(in srgb,#7b3fe4 48%,transparent),transparent 42%),
  radial-gradient(circle at 18% 82%,color-mix(in srgb,#21d4e8 40%,transparent),transparent 36%),
  radial-gradient(circle at 50% 50%,color-mix(in srgb,#ffc857 30%,transparent),transparent 30%),
  radial-gradient(circle at 88% 60%,color-mix(in srgb,#e8338b 34%,transparent),transparent 28%);
  mix-blend-mode:${t.blend};opacity:${t.op}}</style><div class=a></div><div class=f></div>`);
 await p.waitForTimeout(300);
 await p.screenshot({path:R+'bg-'+k+sfx+'.jpg',type:'jpeg',quality:84});
 await p.close();}
await b.close();})();
