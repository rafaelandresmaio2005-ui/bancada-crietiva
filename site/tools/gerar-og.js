// Gera site/img/og.jpg (imagem de partilha nas redes, 1200 × 630) a partir de tools/og.html.
// Precisa de um servidor local para carregar os tipos de letra: na raiz do repositório,
//   python3 -m http.server 8765   e depois   node site/tools/gerar-og.js
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
(async()=>{
  const b=await chromium.launch();
  const pg=await b.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
  await pg.goto(process.env.OG_URL||'http://127.0.0.1:8765/site/tools/og.html');
  await pg.evaluate(()=>document.fonts.ready); await pg.waitForTimeout(300);
  // JPEG: os degradés do fundo ficam mais leves do que em PNG
  fs.writeFileSync(path.join(__dirname,'..','img','og.jpg'), await pg.screenshot({type:'jpeg',quality:88}));
  await b.close(); console.log('img/og.jpg');
})();
