// Leitura de brincos por foto, 100% no celular (Tesseract.js; offline depois da 1ª vez).
//  - Brinco AMARELO redondo (principal): o número é escrito em volta do círculo.
//    O app acha o círculo amarelo pela cor e "desenrola" o anel numa faixa reta antes de ler.
//  - Caravana VERMELHA (opcional): o app acha a placa vermelha pela cor, recorta e lê o número grande.
// Uso: const r = await LerBrinco.ler(foto, progresso)
//      r.brinco   -> números lidos no brinco amarelo (mais provável primeiro)
//      r.caravana -> números lidos na caravana vermelha
//      r.numeros  -> todos (para busca)
(function(){
  const BASE = 'lib/';
  let workerPromise = null;

  function carregarScript(src){
    return new Promise((ok, erro) => {
      if (window.Tesseract) return ok();
      const s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = () => erro(new Error('Não foi possível carregar a leitura de brinco'));
      document.head.appendChild(s);
    });
  }
  async function obterWorker(progresso){
    if (!workerPromise){
      workerPromise = (async () => {
        await carregarScript(BASE + 'tesseract.min.js');
        return await Tesseract.createWorker('eng', 1, {
          workerPath: BASE + 'worker.min.js', corePath: BASE, langPath: BASE.replace(/\/$/, ''),
          gzip: true, cacheMethod: 'write',
          logger: m => { if (progresso && m && typeof m.progress === 'number') progresso(m); }
        });
      })().catch(e => { workerPromise = null; throw e; });
    }
    return workerPromise;
  }
  async function abrirImagem(blob){
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
    catch (e) {
      return await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i);
        i.onerror = () => erro(new Error('Não foi possível abrir a foto')); i.src = URL.createObjectURL(blob); });
    }
  }
  function canvasDe(img, max){
    const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w*k); c.height = Math.round(h*k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }

  // ---------- cor ----------
  function hsv(r, g, b){
    const mx = Math.max(r,g,b), mn = Math.min(r,g,b), d = mx - mn; let h = 0;
    if (d){ if (mx === r) h = ((g-b)/d) % 6; else if (mx === g) h = (b-r)/d + 2; else h = (r-g)/d + 4; h *= 60; if (h < 0) h += 360; }
    return [h, mx ? d/mx : 0, mx/255];
  }
  const EH = {
    amarelo:  (h,s,v) => h >= 38 && h <= 68 && s >= 0.38 && v >= 0.45,
    vermelho: (h,s,v) => (h >= 342 || h <= 12) && s >= 0.45 && v >= 0.45,
    vermelhoClaro: (h,s,v) => (h >= 340 || h <= 14) && s >= 0.36 && v >= 0.50
  };
  // maior região contínua da cor (análise em baixa resolução)
  function maiorRegiao(c, cor){
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0,0,W,H).data;
    const m = new Uint8Array(W*H);
    for (let i = 0, p = 0; p < W*H; p++, i += 4){ const [h,s,v] = hsv(d[i],d[i+1],d[i+2]); if (EH[cor](h,s,v)) m[p] = 1; }
    const vis = new Uint8Array(W*H), fila = new Int32Array(W*H); let melhor = null;
    for (let p0 = 0; p0 < W*H; p0++){
      if (!m[p0] || vis[p0]) continue;
      let ini = 0, fim = 0; fila[fim++] = p0; vis[p0] = 1;
      let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
      while (ini < fim){
        const p = fila[ini++], x = p % W, y = (p / W) | 0; n++; sx += x; sy += y; sxx += x*x; syy += y*y; sxy += x*y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const q of [p-1, p+1, p-W, p+W]){
          if (q < 0 || q >= W*H || vis[q] || !m[q]) continue;
          if ((q === p-1 && x === 0) || (q === p+1 && x === W-1)) continue;
          vis[q] = 1; fila[fim++] = q;
        }
      }
      if (!melhor || n > melhor.n){
        const cx = sx/n, cy = sy/n, m20 = sxx/n - cx*cx, m02 = syy/n - cy*cy, m11 = sxy/n - cx*cy;
        const eixo = 0.5 * Math.atan2(2*m11, m20 - m02) * 180 / Math.PI;   // eixo maior, a partir da horizontal
        melhor = { n, cx, cy, x0, y0, x1, y1, eixo };
      }
    }
    return (melhor && melhor.n > W*H*0.002) ? melhor : null;
  }

  // ---------- preparação ----------
  // tons de cinza onde a tinta preta fica escura e o brinco claro; binariza com Otsu
  function binarizar(c, canal){
    const ctx = c.getContext('2d'), img = ctx.getImageData(0,0,c.width,c.height), d = img.data, hist = new Array(256).fill(0);
    for (let i = 0; i < d.length; i += 4){
      const g = canal === 'r' ? d[i] : canal === 'rg' ? (d[i] + d[i+1]) >> 1 : Math.round(0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]);
      d[i] = g; hist[g]++;
    }
    const tot = d.length/4; let soma = 0; for (let t = 0; t < 256; t++) soma += t*hist[t];
    let sB = 0, wB = 0, melhor = 0, lim = 128;
    for (let t = 0; t < 256; t++){ wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t*hist[t];
      const mB = sB/wB, mF = (soma-sB)/wF, v = wB*wF*(mB-mF)*(mB-mF); if (v > melhor){ melhor = v; lim = t; } }
    for (let i = 0; i < d.length; i += 4){ const g = d[i] > lim ? 255 : 0; d[i] = d[i+1] = d[i+2] = g; d[i+3] = 255; }
    ctx.putImageData(img, 0, 0); return c;
  }
  // limiar local (média da vizinhança): bom para sombra e sujeira
  function binarizarLocal(c, canal, raio, fator){
    const W = c.width, H = c.height, ctx = c.getContext('2d'), img = ctx.getImageData(0,0,W,H), d = img.data;
    const g = new Float32Array(W*H);
    for (let p = 0, i = 0; p < W*H; p++, i += 4) g[p] = canal === 'r' ? d[i] : canal === 'rg' ? (d[i]+d[i+1])/2 : 0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];
    const I = new Float64Array((W+1)*(H+1));
    for (let y = 0; y < H; y++){ let s = 0; for (let x = 0; x < W; x++){ s += g[y*W+x]; I[(y+1)*(W+1)+x+1] = I[y*(W+1)+x+1] + s; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
      const xa = Math.max(0,x-raio), xb = Math.min(W-1,x+raio), ya = Math.max(0,y-raio), yb = Math.min(H-1,y+raio);
      const area = (xb-xa+1)*(yb-ya+1), soma = I[(yb+1)*(W+1)+xb+1] - I[ya*(W+1)+xb+1] - I[(yb+1)*(W+1)+xa] + I[ya*(W+1)+xa];
      const v = g[y*W+x] < (soma/area)*fator ? 0 : 255, i = (y*W+x)*4; d[i]=d[i+1]=d[i+2]=v; d[i+3]=255;
    }
    ctx.putImageData(img,0,0); return c;
  }
  // deixa só a tinta preta dentro da placa vermelha; o resto (orelha, chão, outro brinco) fica branco
  function caixa(m, W, H, r, modo){ // dilatação (max) ou erosão (min) com janela quadrada, via soma acumulada
    const I = new Int32Array((W+1)*(H+1)), out = new Uint8Array(W*H);
    for (let y = 0; y < H; y++){ let s = 0; for (let x = 0; x < W; x++){ s += m[y*W+x]; I[(y+1)*(W+1)+x+1] = I[y*(W+1)+x+1] + s; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
      const xa = Math.max(0,x-r), xb = Math.min(W-1,x+r), ya = Math.max(0,y-r), yb = Math.min(H-1,y+r);
      const soma = I[(yb+1)*(W+1)+xb+1] - I[ya*(W+1)+xb+1] - I[(yb+1)*(W+1)+xa] + I[ya*(W+1)+xa];
      out[y*W+x] = modo === 'dil' ? (soma > 0 ? 1 : 0) : (soma === (xb-xa+1)*(yb-ya+1) ? 1 : 0);
    }
    return out;
  }
  function isolarPlaca(c, claro){
    const W = c.width, H = c.height, ctx = c.getContext('2d'), img = ctx.getImageData(0,0,W,H), d = img.data;
    const red = new Uint8Array(W*H), dark = new Uint8Array(W*H);
    for (let p = 0, i = 0; p < W*H; p++, i += 4){ const [h,s,v] = hsv(d[i],d[i+1],d[i+2]);
      if ((h >= 335 || h <= 18) && s >= (claro ? 0.30 : 0.35) && v >= (claro ? 0.40 : 0.35)) red[p] = 1; else if (v < (claro ? 0.50 : 0.55)) dark[p] = 1; }
    // fechamento: tapa os "buracos" dos números dentro da placa
    const r = Math.max(3, Math.round(Math.min(W,H) * 0.07));
    const regiao = caixa(caixa(red, W, H, r, 'dil'), W, H, r, 'ero');
    for (let p = 0, i = 0; p < W*H; p++, i += 4){ const v = (regiao[p] && !red[p] && dark[p]) ? 0 : 255; d[i]=d[i+1]=d[i+2]=v; d[i+3]=255; }
    ctx.putImageData(img,0,0); return c;
  }
  // acha a fileira de números grandes (peças pretas altas e parecidas) e recorta só ela
  function fileiraDeNumeros(c){
    const W = c.width, H = c.height, d = c.getContext('2d').getImageData(0,0,W,H).data;
    const preto = new Uint8Array(W*H); for (let p = 0, i = 0; p < W*H; p++, i += 4) preto[p] = d[i] < 128 ? 1 : 0;
    const vis = new Uint8Array(W*H), fila = new Int32Array(W*H), comps = [];
    for (let p0 = 0; p0 < W*H; p0++){
      if (!preto[p0] || vis[p0]) continue;
      let ini = 0, fim = 0; fila[fim++] = p0; vis[p0] = 1; let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
      while (ini < fim){ const p = fila[ini++], x = p % W, y = (p/W)|0; n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (const q of [p-1,p+1,p-W,p+W]){ if (q < 0 || q >= W*H || vis[q] || !preto[q]) continue; if ((q===p-1&&x===0)||(q===p+1&&x===W-1)) continue; vis[q] = 1; fila[fim++] = q; } }
      const h = y1-y0+1, w = x1-x0+1;
      if (h > H*0.10 && h < H*0.55 && h > w*1.1 && n > h*w*0.18) comps.push({ x0, y0, x1, y1, h, cy:(y0+y1)/2 });
    }
    if (!comps.length) return null;
    // agrupa peças na mesma altura (mesma linha) e pega o grupo com mais peças
    let melhor = null;
    for (const a of comps){
      const g = comps.filter(b => Math.abs(b.cy - a.cy) < a.h*0.45 && Math.abs(b.h - a.h) < a.h*0.35);
      if (!melhor || g.length > melhor.length) melhor = g;
    }
    if (melhor.length < 2) return null;
    const x0 = Math.min(...melhor.map(b=>b.x0)), x1 = Math.max(...melhor.map(b=>b.x1)), y0 = Math.min(...melhor.map(b=>b.y0)), y1 = Math.max(...melhor.map(b=>b.y1));
    const m = Math.round((y1-y0)*0.25), alvo = 110, k = alvo/(y1-y0+1);
    const out = document.createElement('canvas'); out.width = Math.round((x1-x0+1+2*m)*k); out.height = Math.round((y1-y0+1+2*m)*k);
    const ctx = out.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,out.width,out.height);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(c, x0-m, y0-m, x1-x0+1+2*m, y1-y0+1+2*m, 0, 0, out.width, out.height);
    return { canvas: out, pecas: melhor.length };
  }
  function recorte(src, x, y, w, h, alturaAlvo, angulo){
    const k = alturaAlvo / h, c = document.createElement('canvas');
    const rad = (angulo||0) * Math.PI/180, W = Math.round(w*k), H = Math.round(h*k);
    c.width = Math.round(Math.abs(W*Math.cos(rad)) + Math.abs(H*Math.sin(rad)));
    c.height = Math.round(Math.abs(W*Math.sin(rad)) + Math.abs(H*Math.cos(rad)));
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,c.width,c.height);
    ctx.translate(c.width/2, c.height/2); ctx.rotate(rad); ctx.drawImage(src, x, y, w, h, -W/2, -H/2, W, H);
    return c;
  }
  // "desenrola" o anel do brinco redondo: cada coluna é um ângulo, cada linha um raio (de fora para dentro)
  function desenrolar(src, cx, cy, r, rIn, rOut, inverterSentido){
    const sd = src.getContext('2d').getImageData(0,0,src.width,src.height), S = sd.data, SW = src.width, SH = src.height;
    const alt = Math.max(40, Math.round((rOut - rIn) * r * 2.2));
    const comp = Math.round(2 * Math.PI * r * 0.8 * 2.2 * 2);       // duas voltas, para não cortar o número na emenda
    const c = document.createElement('canvas'); c.width = comp; c.height = alt;
    const ctx = c.getContext('2d'), out = ctx.createImageData(comp, alt), O = out.data;
    for (let x = 0; x < comp; x++){
      let a = (x / comp) * 4 * Math.PI - Math.PI/2; if (inverterSentido) a = -a - Math.PI;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (let y = 0; y < alt; y++){
        const rr = r * (rOut - (rOut - rIn) * (y / (alt-1)));
        const fx = cx + rr*ca, fy = cy + rr*sa, o = (y*comp + x)*4;
        const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
        if (x0 < 0 || y0 < 0 || x0+1 >= SW || y0+1 >= SH){ O[o]=O[o+1]=O[o+2]=255; O[o+3]=255; continue; }
        for (let k = 0; k < 3; k++){
          const i00 = (y0*SW + x0)*4 + k, i10 = i00 + 4, i01 = i00 + SW*4, i11 = i01 + 4;
          O[o+k] = (S[i00]*(1-ax) + S[i10]*ax)*(1-ay) + (S[i01]*(1-ax) + S[i11]*ax)*ay;
        }
        O[o+3]=255;
      }
    }
    if (inverterSentido){ // texto de cabeça para baixo nesse sentido: gira 180°
      const t = document.createElement('canvas'); t.width = comp; t.height = alt; const tx = t.getContext('2d');
      ctx.putImageData(out,0,0); tx.translate(comp, alt); tx.rotate(Math.PI); tx.drawImage(c,0,0); return t;
    }
    ctx.putImageData(out, 0, 0); return c;
  }

  async function ocr(w, canvas, psm, whitelist){
    await w.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: whitelist || '0123456789' });
    const { data } = await w.recognize(canvas);
    return { texto: data.text || '', palavras: (data.words || []).map(x => ({ t: x.text || '', conf: x.confidence || 0 })) };
  }
  // grupos de dígitos; junta grupos vizinhos (ex.: "00166 2434" -> "001662434")
  function numerosDe(texto, minimo){
    const linhas = texto.split(/\n+/), out = [];
    for (const l of linhas){
      const g = (l.match(/\d+/g) || []);
      for (let i = 0; i < g.length; i++){
        if (g[i].length >= minimo) out.push(g[i]);
        if (i+1 < g.length && (g[i] + g[i+1]).length >= minimo) out.push(g[i] + g[i+1]);
      }
    }
    return out;
  }
  function ordenar(lista, tamanhoPreferido){ // mais vezes lido (e no tamanho esperado) primeiro
    const cont = new Map(); for (const n of lista) cont.set(n, (cont.get(n)||0) + 1);
    const peso = ([n, c]) => c * (tamanhoPreferido && n.length === tamanhoPreferido ? 2 : 1);
    return [...cont.entries()].sort((a,b) => (peso(b)-peso(a)) || (b[0].length - a[0].length)).map(e => e[0]);
  }

  async function ler(blob, progresso, opcoes){
    const dbg = opcoes && opcoes.debug ? [] : null;
    const w = await obterWorker(progresso);
    const img = await abrirImagem(blob);
    const grande = canvasDe(img, 2000), peq = canvasDe(img, 420), k = grande.width / peq.width;
    const brinco = [], caravana = [];

    // ---- caravana vermelha (número grande) ----
    let rv = null;
    const confiavel = () => { const o = ordenar(caravana, 4); return o.length && caravana.filter(n => n === o[0]).length >= 3 && o[0].length === 4; };
    for (const variante of ['vermelho', 'vermelhoClaro']){
      const reg = maiorRegiao(peq, variante); if (!reg) continue; rv = rv || reg;
      const pad = 0.25, x = Math.max(0,(reg.x0 - (reg.x1-reg.x0)*pad)*k), y = Math.max(0,(reg.y0 - (reg.y1-reg.y0)*pad)*k);
      const ww = Math.min(grande.width - x, (reg.x1-reg.x0)*(1+2*pad)*k), hh = Math.min(grande.height - y, (reg.y1-reg.y0)*(1+2*pad)*k);
      let fi = reg.eixo - 90; while (fi > 45) fi -= 90; while (fi < -45) fi += 90;   // inclinação em relação à vertical
      for (const ang of [-fi, fi, 0, -fi-6, -fi+6, fi-6, fi+6]){
        const c = isolarPlaca(recorte(grande, x, y, ww, hh, 600, ang), variante === 'vermelhoClaro');
        const fil = fileiraDeNumeros(c);
        if (dbg) dbg.push((fil ? fil.canvas : c).toDataURL('image/jpeg', 0.6));
        if (fil){
          for (const psm of ['7', '8']){
            const r = await ocr(w, fil.canvas, psm, '0123456789');
            const nums = numerosDe(r.texto, 3).filter(n => n.length <= 6);
            caravana.push(...nums, ...nums.filter(n => n.length === fil.pecas)); // peso extra se bate com o nº de algarismos
          }
        }
        if (confiavel()) break;
      }
      if (confiavel()) break;
    }

    // ---- brinco amarelo redondo (número em volta do círculo) ----
    const ra = maiorRegiao(peq, 'amarelo');
    if (ra){
      const cx = ra.cx * k, cy = ra.cy * k;
      const r = Math.max(ra.x1 - ra.x0, ra.y1 - ra.y0) / 2 * k;
      const tentativas = [[0.50, 0.98, false], [0.42, 0.92, false], [0.50, 0.98, true], [0.58, 1.02, false]];
      for (const [ri, ro, inv] of tentativas){
        const faixa = desenrolar(grande, cx, cy, r, ri, ro, inv);
        const copia = () => { const t = document.createElement('canvas'); t.width = faixa.width; t.height = faixa.height; t.getContext('2d').drawImage(faixa,0,0); return t; };
        for (const [modo, canal] of [['local','rg'], ['otsu','rg'], ['local','g']]){
          const c = modo === 'local' ? binarizarLocal(copia(), canal, Math.round(faixa.height*0.6), 0.82) : binarizar(copia(), canal);
          if (dbg) dbg.push(c.toDataURL('image/jpeg', 0.6));
          for (const psm of ['7', '11']){
            const res = await ocr(w, c, psm, '0123456789 ');
            brinco.push(...numerosDe(res.texto, 4));
          }
        }
        if (ordenar(brinco).some(n => n.length >= 8)) break;
      }
    }

    const b = ordenar(brinco), cv = ordenar(caravana, 4);
    const resultado = { brinco: b, caravana: cv, numeros: [...new Set([...b, ...cv])], achouAmarelo: !!ra, achouVermelho: !!rv };
    if (dbg) resultado.debug = dbg;
    return resultado;
  }

  // Recortes para a IA online: zoom do brinco amarelo, anel desenrolado (colorido) e zoom da caravana.
  // Rápido (só cor e geometria, sem leitura), roda no celular antes de enviar.
  function jpeg64(c, q){ return c.toDataURL('image/jpeg', q || 0.88).split(',')[1]; }
  function reduzir(c, max){ if (Math.max(c.width, c.height) <= max) return c; return canvasDe(c, max); }
  async function recortesParaIA(blob){
    const img = await abrirImagem(blob);
    const grande = canvasDe(img, 2400), peq = canvasDe(img, 420), k = grande.width / peq.width, out = {};
    const ra = maiorRegiao(peq, 'amarelo');
    if (ra){
      const cx = ra.cx * k, cy = ra.cy * k, r = Math.max(ra.x1 - ra.x0, ra.y1 - ra.y0) / 2 * k;
      const lado = r * 2.6, x = Math.max(0, cx - lado/2), y = Math.max(0, cy - lado/2);
      const w = Math.min(grande.width - x, lado), h = Math.min(grande.height - y, lado);
      const z = document.createElement('canvas'); const esc = Math.min(4, 900 / Math.max(w, h));
      z.width = Math.round(w*esc); z.height = Math.round(h*esc);
      const zc = z.getContext('2d'); zc.imageSmoothingQuality = 'high'; zc.drawImage(grande, x, y, w, h, 0, 0, z.width, z.height);
      out.amarelo = jpeg64(z, 0.9);
      out.faixa = jpeg64(reduzir(desenrolar(grande, cx, cy, r, 0.40, 1.0, false), 1800), 0.9);
    }
    for (const variante of ['vermelho', 'vermelhoClaro']){
      const rv = maiorRegiao(peq, variante); if (!rv) continue;
      const pad = 0.15, x = Math.max(0,(rv.x0 - (rv.x1-rv.x0)*pad)*k), y = Math.max(0,(rv.y0 - (rv.y1-rv.y0)*pad)*k);
      const w = Math.min(grande.width - x, (rv.x1-rv.x0)*(1+2*pad)*k), h = Math.min(grande.height - y, (rv.y1-rv.y0)*(1+2*pad)*k);
      if (w < 20 || h < 20) continue;
      const z = document.createElement('canvas'); const esc = Math.min(3, 700 / Math.max(w, h));
      z.width = Math.round(w*esc); z.height = Math.round(h*esc); z.getContext('2d').drawImage(grande, x, y, w, h, 0, 0, z.width, z.height);
      out.vermelho = jpeg64(z, 0.88); break;
    }
    return out;
  }

  window.LerBrinco = { ler, recortesParaIA, preparar: () => obterWorker() };
})();
