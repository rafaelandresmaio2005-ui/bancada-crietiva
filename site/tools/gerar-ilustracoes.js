/* Gera as ilustrações do site (site/img/*.svg) a partir da Bancada (../../index.html).
   Uso: node site/tools/gerar-ilustracoes.js [nome ...]   (precisa do Playwright com o Chromium)
   As cenas usam os circuitos de exemplo da Bancada: se um circuito mudar lá, volta a correr este script. */
const path=require('path'), fs=require('fs');
const {chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'..','..'), OUT=path.join(ROOT,'site','img');

const LIGHT={grid:'#0E3B2E', gridO:0.10, gridW:0.5, shadow:0.13, pad:10, t:0.3};
const DARK={grid:'#ffffff', gridO:0.10, gridW:0.5, shadow:0.30, pad:12, t:0.3};
const B=(t,x,y,r,p,e)=>[t,x,y,r||0,p,e];

const SCENES = {
  // capa: Circuito 7 (MCU 2×2 + bloco bateria + três LEDs), com os LEDs acesos
  'capa-circuito7': [{ex:'k7'}, {...DARK, aspect:1.25, pad:26, gridIn:0.42}],
  // galeria (circuitos de exemplo da Bancada)
  'circuito01': [{ex:'k1'}, {...LIGHT, aspect:4/3}],
  'circuito02': [{ex:'k2'}, {...LIGHT, aspect:4/3}],
  'circuito05': [{ex:'k5'}, {...LIGHT, aspect:4/3}],
  'circuito06': [{ex:'k6'}, {...LIGHT, aspect:4/3, t:0.05}],
  'circuito09': [{ex:'k12'}, {...LIGHT, aspect:4/3}],
  'circuito11': [{ex:'k15'}, {...LIGHT, aspect:4/3}],
  // como funciona
  'passo-encaixar': [{b:[B('resistor',0,0,0,{r:220}),B('led',1,0,0,{color:'red'},{dx:18})]}, {...LIGHT, grid:null, extra:'encaixar', aspect:4/3, pad:14}],
  'passo-experimentar': [{b:[B('corner',0,0,0),B('battery',1,0,0),B('corner',3,0,1),B('led',3,1,1,{color:'red'}),B('corner',3,2,2),B('wire',2,2,0),B('wire',1,2,0),B('corner',0,2,3),B('wire',0,1,1)]}, {...LIGHT, grid:null, aspect:4/3, pad:12}],
  'passo-perceber': [{b:[B('led',0,0,0,{color:'green'})]}, {...LIGHT, grid:null, extra:'perceber', aspect:4/3, pad:14, t:0}],
  // anatomia de um bloco
  'anatomia-bloco': [{b:[B('led',0,0,0,{color:'red'})]}, {...LIGHT, grid:null, extra:'anatomia', pad:8, t:0, shadow:0.10}],
};
const TILES = {
  'kit1': [{t:'battery',w:2,lpos:'bl'},{t:'led',props:{color:'red'}},{t:'led',props:{color:'green'}},{t:'switch',props:{on:false}},{t:'button'},{t:'buzzer'},{t:'wire'},{t:'corner'},{t:'tee'},{t:'cross'},{t:'bridge'}],
  'kit2': [{t:'resistor',props:{r:220}},{t:'resistor',props:{r:1000}},{t:'resistor',props:{r:4700}},{t:'resistor',props:{r:10000}},{t:'pot',props:{r:10000,pos:0.5},label:'10 kΩ'},{t:'ldr',props:{light:0.6},label:'LDR',lpos:'bl'}],
  'kit3': [{t:'mcu2',w:2,h:2},{t:'capacitor',props:{c:470e-6},lpos:'bl'},{t:'diode',label:'1N4007'},{t:'diode',label:'1N4148'},{t:'diode',label:'3,3 V',zener:true},{t:'npn',label:'BC547',lpos:'br',lsize:7.5}],
};

(async()=>{
  const b=await chromium.launch();
  const pg=await b.newPage();
  const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto('file://'+path.join(ROOT,'index.html')); await pg.waitForTimeout(300);
  await pg.addScriptTag({path:path.join(__dirname,'iso.js')});
  const only=process.argv.slice(2), want=n=>!only.length||only.includes(n);
  for(const [name,[spec,opt]] of Object.entries(SCENES)) if(want(name)){
    const svg=await pg.evaluate(([s,o])=>isoScene(s,o),[spec,opt]);
    fs.writeFileSync(path.join(OUT,name+'.svg'),svg); console.log(name, svg.length,'B');
  }
  for(const [name,items] of Object.entries(TILES)) if(want(name)){
    const svg=await pg.evaluate(([it])=>tileSheet(it,6),[items]);
    fs.writeFileSync(path.join(OUT,name+'.svg'),svg); console.log(name, svg.length,'B');
  }
  if(errs.length){ console.log('erros:',errs); process.exitCode=1; }
  await b.close();
})();
