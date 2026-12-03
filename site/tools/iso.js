/* Ilustrações isométricas dos blocos Puzzle Circuits.
   Corre dentro da página da Bancada (index.html, na raiz do repositório): usa os tipos, os símbolos (sym) e o
   simulador da Bancada, para as ilustrações mostrarem os mesmos blocos e o mesmo estado (LEDs acesos, etc.).
   Unidades: milímetros (1 quadrícula = 40 mm, altura do bloco = 20 mm). Gerado por gerar-ilustracoes.js. */
(function(){
const C30=Math.cos(Math.PI/6), S30=0.5, U=40/S, H=20, GAP=0.9;
const PAL={top:'#F7F4EC', left:'#E2DACA', right:'#CBC0AB', ink:'#26332D', gold:'#C9A24A', house:'#2E3230',
  chip:'#24302B', chipInk:'#A9BDB2', tileEdge:'#9AA79E', hot:'#FF8A65', accent:'#2F8A62'};
const VARS={ink:PAL.ink, trace:PAL.ink, 'tile-pas':PAL.top, 'tile-lig':PAL.top, 'tile-edge':PAL.tileEdge,
  chip:PAL.chip, 'chip-ink':PAL.chipInk, gold:PAL.gold, hot:PAL.hot, accent:PAL.accent};
const f2=v=>(+v).toFixed(2).replace(/\.?0+$/,'');
const P=(x,y,z)=>[(x-y)*C30, (x+y)*S30-z];
const pts=a=>a.map(p=>f2(p[0])+','+f2(p[1])).join(' ');
const css=s=>s.replace(/var\(--([a-z-]+)\)/g,(m,n)=>VARS[n]||PAL.ink);
const esc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const LBL={battery:'5 V', mcu2:'MCU'};
const FONT='font-family="Helvetica, Arial, sans-serif"';

const INK='#0E3B2E';
// padrão tipo QR (21 × 21 módulos, com os três quadrados de posição); só ilustração, não se lê
function qr(x,y,size,seed){
  const n=21, m=size/n; let r='', sd=seed||7;
  const rnd=()=>(sd=sd*16807%2147483647)/2147483647;
  const fin=(i,j)=>{ for(const [a,b] of [[0,0],[14,0],[0,14]]){ const u=i-a, v=j-b; if(u>=-1&&u<=7&&v>=-1&&v<=7){ if(u<0||v<0||u>6||v>6) return 0; return (u===0||u===6||v===0||v===6||(u>=2&&u<=4&&v>=2&&v<=4))?1:0; } } return -1; };
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){ let k=fin(i,j); if(k<0) k=(i===6||j===6)?((i+j)%2===0?1:0):(rnd()<0.47?1:0); if(k) r+=`M${f2(x+i*m)} ${f2(y+j*m)}h${f2(m)}v${f2(m)}h${f2(-m)}z`; }
  return `<path d="${r}" fill="${PAL.ink}"/>`;
}
const EXTRAS={
  // dois blocos a encaixar: seta dupla por cima da folga
  encaixar(c){ const [a,b]=c.blocks, y=(a.y0+a.y1)/2-4, z=c.H+16, L=c.P(a.x1-6,y,z), R=c.P(b.x0+6,y,z);
    const ah=(p,q)=>{ const dx=q[0]-p[0], dy=q[1]-p[1], l=Math.hypot(dx,dy), ux=dx/l, uy=dy/l; return `M${f2(q[0]-ux*5-uy*3)} ${f2(q[1]-uy*5+ux*3)}L${f2(q[0])} ${f2(q[1])}L${f2(q[0]-ux*5+uy*3)} ${f2(q[1]-uy*5-ux*3)}`; };
    const M=[(L[0]+R[0])/2,(L[1]+R[1])/2];
    return `<g fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M${f2(L[0])} ${f2(L[1])}L${f2(M[0]-3)} ${f2(M[1]-1.7)}${ah(L,[M[0]-3,M[1]-1.7])}"/><path d="M${f2(R[0])} ${f2(R[1])}L${f2(M[0]+3)} ${f2(M[1]+1.7)}${ah(R,[M[0]+3,M[1]+1.7])}"/></g>`; },
  // bloco + cartão com o código QR da base
  perceber(c){ const a=c.blocks[0], F=c.P(a.x1-6,a.y1,1.5), R=c.P(a.x1,a.y0,0), sz=36, q=[R[0]+18,F[1]-sz-6];
    return `<path d="M${f2(F[0])} ${f2(F[1])}C${f2(F[0]+14)} ${f2(F[1]+6)} ${f2(q[0]-16)} ${f2(q[1]+sz)} ${f2(q[0]-4)} ${f2(q[1]+sz/2+4)}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="2.5 2.5"/>`
      +`<circle cx="${f2(F[0])}" cy="${f2(F[1])}" r="1.3" fill="${INK}"/>`
      +`<rect x="${f2(q[0]-4)}" y="${f2(q[1]-4)}" width="${sz+8}" height="${sz+8}" rx="3" fill="#fff" stroke="#D9D1C1" stroke-width="0.8"/>`+qr(q[0],q[1],sz,11); },
  // cotas (40 × 40 × 20 mm) e marcadores numerados
  anatomia(c){ const a=c.blocks[0], P=c.P, o=9; let s='';
    const dim=(p,q,txt,tx,ty,anchor)=>{ const d=[q[0]-p[0],q[1]-p[1]], l=Math.hypot(...d), n=[-d[1]/l*2.2,d[0]/l*2.2];
      return `<path d="M${f2(p[0])} ${f2(p[1])}L${f2(q[0])} ${f2(q[1])}M${f2(p[0]-n[0])} ${f2(p[1]-n[1])}l${f2(2*n[0])} ${f2(2*n[1])}M${f2(q[0]-n[0])} ${f2(q[1]-n[1])}l${f2(2*n[0])} ${f2(2*n[1])}" stroke="${INK}" stroke-width=".7" fill="none"/>`
        +`<text x="${f2(tx)}" y="${f2(ty)}" text-anchor="${anchor}" font-size="6.2" font-weight="700" fill="${INK}" ${FONT}>${txt}</text>`; };
    const p1=P(a.x0,a.y1+o,0), q1=P(a.x1,a.y1+o,0); s+=dim(p1,q1,'40 mm',(p1[0]+q1[0])/2-4,(p1[1]+q1[1])/2+9,'end');
    const p2=P(a.x1+o,a.y1,0), q2=P(a.x1+o,a.y0,0); s+=dim(p2,q2,'40 mm',(p2[0]+q2[0])/2+4,(p2[1]+q2[1])/2+9,'start');
    const b0=P(a.x0,a.y1,0), b1=P(a.x0,a.y1,c.H), xx=b0[0]-o; s+=dim([xx,b0[1]],[xx,b1[1]],'20 mm',xx-3,(b0[1]+b1[1])/2+2,'end');
    const mk=(n,pt,dx,dy)=>{ const m=[pt[0]+dx,pt[1]+dy]; return `<path d="M${f2(pt[0])} ${f2(pt[1])}L${f2(m[0])} ${f2(m[1])}" stroke="${INK}" stroke-width=".6"/><circle cx="${f2(pt[0])}" cy="${f2(pt[1])}" r="1.1" fill="${INK}"/><circle cx="${f2(m[0])}" cy="${f2(m[1])}" r="4.6" fill="${INK}"/><text x="${f2(m[0])}" y="${f2(m[1]+2.2)}" text-anchor="middle" font-size="6.2" font-weight="700" fill="#fff" ${FONT}>${n}</text>`; };
    const cx=(a.x0+a.x1)/2, cy=(a.y0+a.y1)/2;
    s+=mk(1,P(cx-4,cy-2,c.H),-26,-30);
    s+=mk(2,P(a.x1,cy,10),30,-22);
    s+=mk(3,P(a.x1-3,a.y1,0.5),24,22);
    return s; },
};

// símbolo da face de cima (unidades da Bancada, 60 por quadrícula), já rodado
function topSym(b,o){
  let s=sym(b,()=>PAL.ink,b.type==='mcu2'?null:o);
  if(b.type==='mcu2') s=s.replace(/<circle cx="-?30" cy="-?30" r="3"[^>]*\/>/g,'');
  if(b.zener) s=s.replace('d="M9 -10V10"','d="M4 -13L9 -10V10L14 13"');
  return `<g transform="rotate(${b.rot*90}) scale(${b.flip?-1:1} 1)">${s}</g>`;
}
function topLabels(b){
  const T=TYPES[b.type], [dw,dh]=DIM(b.type,b.rot), fs=b.lsize||10.5;
  let s='';
  if(b.type==='mcu2'){
    // nome de cada pino ao lado da sua ligação (à direita das verticais, por cima das horizontais)
    T.t.forEach(t=>t[1].forEach(bp=>{ const [cx,cy,f]=xport(bp,b), px=(cx-(dw-1)/2)*S+FACE_PT[f][0]*0.66, py=(cy-(dh-1)/2)*S+FACE_PT[f][1]*0.66;
      // verticais: à direita da ligação; horizontais: por cima, encostadas ao bordo (para não tocar no chip)
      const x=f%2===0?px+12:(f===1?dw*S/2-2:-dw*S/2+2), y=f%2===0?py+3:py-5, an=f%2===0?'middle':(f===1?'end':'start');
      s+=`<text x="${f2(x)}" y="${f2(y)}" text-anchor="${an}" font-size="7" font-weight="700" fill="${PAL.ink}" ${FONT}>${esc(t[0])}</text>`; }));
  }
  const lb=b.label!==undefined?b.label:(LBL[b.type]!==undefined?LBL[b.type]:label(b));
  if(lb){
    if(b.type==='mcu2') s+=`<text x="0" y="31" text-anchor="middle" font-size="10" font-weight="700" fill="${PAL.chipInk}" ${FONT}>${esc(lb)}</text>`;
    else if(b.lpos==='br') s+=`<text x="${f2(dw*S/2-3)}" y="${f2(dh*S/2-6)}" text-anchor="end" font-size="${fs}" font-weight="700" fill="${PAL.ink}" ${FONT}>${esc(lb)}</text>`;
    else if(b.lpos==='bl') s+=`<text x="${f2(-dw*S/2+5)}" y="${f2(dh*S/2-6)}" font-size="${fs}" font-weight="700" fill="${PAL.ink}" ${FONT}>${esc(lb)}</text>`;
    else s+=`<text x="${f2(-dw*S/2+5)}" y="${f2(-dh*S/2+4+fs)}" font-size="${fs}" font-weight="700" fill="${PAL.ink}" ${FONT}>${esc(lb)}</text>`;
  }
  return s;
}
function boxOf(b){ const [w,h]=DIM(b.type,b.rot), dx=b.dx||0, dy=b.dy||0;
  return {x0:b.x*40+GAP+dx, x1:(b.x+w)*40-GAP+dx, y0:b.y*40+GAP+dy, y1:(b.y+h)*40-GAP+dy, w, h}; }

// conector pogo (caixa escura + 2 pinos dourados) numa face lateral visível
function pogo(face,at,c){
  const zc=10, hw=3.8, hh=1.9, pin=0.7, pit=1.27;
  const q = face===1 ? (t,z)=>P(at,t,z) : (t,z)=>P(t,at,z);
  let s=`<polygon points="${pts([q(c-hw,zc+hh),q(c+hw,zc+hh),q(c+hw,zc-hh),q(c-hw,zc-hh)])}" fill="${PAL.house}"/>`;
  for(const k of [-pit,pit]) s+=`<polygon points="${pts([q(c+k-pin,zc+pin),q(c+k+pin,zc+pin),q(c+k+pin,zc-pin),q(c+k-pin,zc-pin)])}" fill="${PAL.gold}"/>`;
  return s;
}

function blockSVG(b,o,opt){
  const bx=boxOf(b), {x0,x1,y0,y1}=bx, cx=(x0+x1)/2, cy=(y0+y1)/2, E=P(cx,cy,H);
  let s='';
  s+=`<polygon points="${pts([P(x0,y1,H),P(x1,y1,H),P(x1,y1,0),P(x0,y1,0)])}" fill="${PAL.left}"/>`;
  s+=`<polygon points="${pts([P(x1,y0,H),P(x1,y1,H),P(x1,y1,0),P(x1,y0,0)])}" fill="${PAL.right}"/>`;
  // conectores nas faces visíveis (+X e +Y)
  TYPES[b.type].t.forEach(t=>t[1].forEach(bp=>{ const [ccx,ccy,f]=xport(bp,b);
    if(f===1) s+=pogo(1,x1,b.y*40+(ccy+0.5)*40+(b.dy||0));
    if(f===2) s+=pogo(2,y1,b.x*40+(ccx+0.5)*40+(b.dx||0)); }));
  // face de cima: retângulo + símbolo + etiquetas, no plano da tampa
  const lw=x1-x0, lh=y1-y0;
  s+=`<g transform="matrix(${f2(C30)} ${S30} ${f2(-C30)} ${S30} ${f2(E[0])} ${f2(E[1])})">`;
  s+=`<rect x="${f2(-lw/2)}" y="${f2(-lh/2)}" width="${f2(lw)}" height="${f2(lh)}" rx="1.4" fill="${PAL.top}"/>`;
  if(o&&o.br>0.04&&b.type==='led'){ const c=(LEDC[b.props.color]||LEDC.red).c; s+=`<circle r="15" fill="${c}" opacity="${f2(0.35*Math.min(1,o.br))}"/>`; }
  s+=`<g transform="scale(${f2(U)})">${topSym(b,o)}${opt.labels===false?'':topLabels(b)}</g>`;
  s+='</g>';
  s+=`<polyline points="${pts([P(x0,y1,H),P(x1,y1,H),P(x1,y0,H)])}" fill="none" stroke="#fff" stroke-width="0.6" stroke-opacity=".9" stroke-linejoin="round"/>`;
  return s;
}

/* spec: {ex:'k7'} ou {blocks:[[tipo,x,y,rot,props,{dx,dy,label,zener}]...], flip:[[x,y]]}
   opt: {t: segundos de simulação, grid: cor da grelha ou null, shadow: opacidade, pad: mm, scale: px por mm,
         extra: função (P)=>svg desenhado por cima, under: função (P)=>svg desenhado por baixo} */
window.isoScene=function(spec,opt){
  opt=Object.assign({t:0.3, grid:null, shadow:0.22, pad:14, scale:1.6, labels:true},opt||{});
  const ex=spec.ex?EX[spec.ex]:spec, flips=new Set((ex.flip||[]).map(f=>f[0]+','+f[1]));
  paused=true; state={blocks:[],nextId:1};
  for(const e of ex.b||ex.blocks){ const b=mk(e[0],e[1],e[2],e[3]||0,e[4]); if(flips.has(e[1]+','+e[2])) b.flip=true; Object.assign(b,e[5]||{}); state.blocks.push(b); }
  buildTopo(); resetSim();
  const h=1/180; for(let i=0;i<Math.round(opt.t*180);i++){ if(topoDirty) buildTopo(); step(h); rt.t+=h; }
  if(opt.pressed) opt.pressed.forEach(([x,y])=>{ const q=state.blocks.find(b=>b.x===x&&b.y===y); if(q) rt.pressed.add(q.id); });
  const blocks=state.blocks.slice().sort((a,b)=>{ const A=boxOf(a), B=boxOf(b); return (A.x0+A.x1+A.y0+A.y1)-(B.x0+B.x1+B.y0+B.y1); });
  // limites dos blocos (mm) para a grelha
  let gx0=1e9,gx1=-1e9,gy0=1e9,gy1=-1e9;
  for(const b of blocks){ const q=boxOf(b); gx0=Math.min(gx0,q.x0); gx1=Math.max(gx1,q.x1); gy0=Math.min(gy0,q.y0); gy1=Math.max(gy1,q.y1); }
  const sh=[7,3];
  let defs='', body='';
  for(const [k,v] of Object.entries(LEDC)) defs+=`<radialGradient id="bl-${k}"><stop offset="0" stop-color="${v.c}" stop-opacity=".55"/><stop offset=".45" stop-color="${v.c}" stop-opacity=".18"/><stop offset="1" stop-color="${v.c}" stop-opacity="0"/></radialGradient>`;
  body+=`<g fill="#000" opacity="${opt.shadow}">`;
  for(const b of blocks){ const q=boxOf(b); body+=`<polygon points="${pts([P(q.x0+sh[0],q.y0+sh[1],0),P(q.x1+sh[0],q.y0+sh[1],0),P(q.x1+sh[0],q.y1+sh[1],0),P(q.x0+sh[0],q.y1+sh[1],0)])}"/>`; }
  body+='</g>';
  for(const b of blocks) body+=blockSVG(b,rt.out.get(b.id),opt);
  for(const b of blocks){ const o=rt.out.get(b.id); if(b.type==='led'&&o&&o.br>0.04){ const q=boxOf(b), E=P((q.x0+q.x1)/2,(q.y0+q.y1)/2,H+4); body+=`<circle cx="${f2(E[0])}" cy="${f2(E[1])}" r="34" fill="url(#bl-${b.props.color||'red'})" opacity="${f2(Math.min(1,0.35+o.br))}"/>`; } }
  if(opt.extra&&EXTRAS[opt.extra]) body+=EXTRAS[opt.extra]({P,f2,pts,blocks:state.blocks.map(boxOf),H});
  body=css(body);
  // caixa: medida no browser (inclui setas, cotas e cartões), sem os brilhos dos LEDs
  const tmp=document.createElementNS('http://www.w3.org/2000/svg','svg'); tmp.style.cssText='position:absolute;left:-9999px;top:0;width:10px;height:10px';
  tmp.innerHTML=`<defs>${defs}</defs><g>${body.replace(/<circle[^>]*fill="url\(#bl-[^"]+\)"[^>]*\/>/g,'')}</g>`; document.body.appendChild(tmp);
  const bb=tmp.querySelector('g').getBBox(); tmp.remove();
  let mnx=bb.x-opt.pad, mxx=bb.x+bb.width+opt.pad, mny=bb.y-opt.pad, mxy=bb.y+bb.height+opt.pad;
  if(opt.aspect){ const w=mxx-mnx, hh=mxy-mny, want=opt.aspect; if(w/hh<want){ const nw=hh*want; mnx-=(nw-w)/2; mxx+=(nw-w)/2; } else { const nh=w/want; mny-=(nh-hh)/2; mxy+=(nh-hh)/2; } }
  const W=mxx-mnx, HH=mxy-mny;
  let s='';
  if(opt.grid){
    const C=P((gx0+gx1)/2,(gy0+gy1)/2,0), rx=Math.min(C[0]-mnx,mxx-C[0]), ry=Math.min(C[1]-mny,mxy-C[1]);
    const ext=Math.max(W,HH)*1.2, X0=Math.floor((gx0-ext)/40)*40, X1=Math.ceil((gx1+ext)/40)*40, Y0=Math.floor((gy0-ext)/40)*40, Y1=Math.ceil((gy1+ext)/40)*40;
    let grid='';
    for(let x=X0;x<=X1;x+=40){ const a=P(x,Y0,0), c=P(x,Y1,0); grid+=`<line x1="${f2(a[0])}" y1="${f2(a[1])}" x2="${f2(c[0])}" y2="${f2(c[1])}"/>`; }
    for(let y=Y0;y<=Y1;y+=40){ const a=P(X0,y,0), c=P(X1,y,0); grid+=`<line x1="${f2(a[0])}" y1="${f2(a[1])}" x2="${f2(c[0])}" y2="${f2(c[1])}"/>`; }
    defs+=`<radialGradient id="gf" gradientUnits="userSpaceOnUse" cx="${f2(C[0])}" cy="${f2(C[1])}" r="${f2(rx)}" gradientTransform="translate(${f2(C[0])} ${f2(C[1])}) scale(1 ${f2(ry/rx)}) translate(${f2(-C[0])} ${f2(-C[1])})"><stop offset="${opt.gridIn||0.45}" stop-color="#fff"/><stop offset=".97" stop-color="#000"/></radialGradient><mask id="gm" maskUnits="userSpaceOnUse" x="${f2(mnx)}" y="${f2(mny)}" width="${f2(W)}" height="${f2(HH)}"><rect x="${f2(mnx)}" y="${f2(mny)}" width="${f2(W)}" height="${f2(HH)}" fill="url(#gf)"/></mask><clipPath id="gc"><rect x="${f2(mnx)}" y="${f2(mny)}" width="${f2(W)}" height="${f2(HH)}"/></clipPath>`;
    s+=`<g clip-path="url(#gc)"><g mask="url(#gm)" stroke="${opt.grid}" stroke-opacity="${opt.gridO||0.12}" stroke-width="${opt.gridW||0.6}">${grid}</g></g>`;
  }
  s+=body;
  const ow=Math.round(W*opt.scale), oh=Math.round(HH*opt.scale);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f2(mnx)} ${f2(mny)} ${f2(W)} ${f2(HH)}" width="${ow}" height="${oh}"><defs>${defs}</defs>${s}</svg>`;
};

/* folha de blocos vistos de cima (para os kits): itens {t, props, rot, w, h, label, zener} em colunas de 40 mm */
window.tileSheet=function(items,cols,opt){
  opt=Object.assign({gap:7, pad:4, scale:1.6},opt||{});
  const occ=new Set(), placed=[]; const G=40+opt.gap;
  for(const it of items){
    const w=it.w||1, h=it.h||1;
    search: for(let r=0;r<50;r++) for(let c=0;c<=cols-w;c++){
      let ok=true; for(let j=0;j<h;j++) for(let i=0;i<w;i++) if(occ.has((c+i)+','+(r+j))) ok=false;
      if(ok){ for(let j=0;j<h;j++) for(let i=0;i<w;i++) occ.add((c+i)+','+(r+j)); placed.push([it,c,r,w,h]); break search; }
    }
  }
  const rows=Math.max(...placed.map(p=>p[2]+p[4]));
  const W=cols*G-opt.gap+2*opt.pad, HH=rows*G-opt.gap+2*opt.pad+3;
  let s='';
  for(const [it,c,r,w,h] of placed){
    const x=opt.pad+c*G, y=opt.pad+r*G, ww=w*G-opt.gap, hh=h*G-opt.gap, cx=x+ww/2, cy=y+hh/2;
    s+=`<rect x="${f2(x)}" y="${f2(y+2.6)}" width="${f2(ww)}" height="${f2(hh)}" rx="3" fill="${PAL.right}"/>`;
    s+=`<rect x="${f2(x)}" y="${f2(y)}" width="${f2(ww)}" height="${f2(hh)}" rx="3" fill="${PAL.top}" stroke="#E3DCCB" stroke-width="0.6"/>`;
    const b={id:-1,type:it.t,x:0,y:0,rot:it.rot||0,flip:false,props:Object.assign({},TYPES[it.t].p||{},it.props||{}),zener:it.zener,label:it.label,lpos:it.lpos,lsize:it.lsize||8.5};
    const sc=(ww/w)/S;  // escala de uma quadrícula
    s+=`<g transform="translate(${f2(cx)} ${f2(cy)}) scale(${f2(sc)})">${topSym(b,it.o||null)}${topLabels(b)}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f2(W)} ${f2(HH)}" width="${Math.round(W*opt.scale)}" height="${Math.round(HH*opt.scale)}" >${css(s)}</svg>`;
};
})();
