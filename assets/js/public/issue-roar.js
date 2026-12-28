// "Roar" transition: shock waves bend the page and the issue window bursts out
// of them. The visible page is painted onto a canvas once, then a WebGL shader
// distorts that picture. Throws when WebGL is missing; the popup then just fades.
const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision highp float;
uniform sampler2D uPage,uWin;uniform vec2 uRes,uO,uW,uH;uniform float uT,uTime,uS,uR;
float ss(float a,float b,float x){return smoothstep(a,b,x);}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float box(vec2 p){vec2 q=abs(p-uW)-uH+uR;return length(max(q,0.))+min(max(q.x,q.y),0.)-uR;}
vec3 page(vec2 p){return texture2D(uPage,clamp(p/uRes,0.,1.)).rgb;}
vec3 over(vec3 bg,vec2 p){float b=box(p);bg*=1.-.55*exp(-max(b,0.)/(uS*.05));return mix(bg,texture2D(uWin,clamp((p-uW)/(2.*uH)+.5,0.,1.)).rgb,ss(1.,-1.,b));}
float back(float x){x-=1.;return 1.+2.7*x*x*x+1.7*x*x;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);float t=uT;
 vec2 d=p-uO;float r=length(d)/uS;vec2 n=d/max(length(d),1.);float fade=1.-ss(.62,1.,t),off=0.,hl=0.;
 for(int i=0;i<4;i++){float R=(t-.05-float(i)*.085)*3.1,x=(r-R)*7.5,A=step(0.,R)*exp(-x*x)*(1.-float(i)*.16);off+=A*sin(x*2.2);hl+=A;}
 off*=fade*uS*.17;
 vec2 sh=vec2(noise(vec2(uTime*40.,1.))-.5,noise(vec2(uTime*40.,7.))-.5)*uS*.03*(1.-ss(.05,.5,t))*ss(0.,.03,t);
 float ch=ss(0.,.02,t)*fade,e=max(back(ss(.22,.72,t)),0.)*ss(.2,.24,t);vec2 ce=mix(uO,uW,ss(.2,.62,t));vec3 c;
 for(int i=0;i<3;i++){float k=1.+float(i)*.28*ch;vec3 g=page(p+sh-n*off*k)*mix(1.,.28,ss(.1,.7,t));
  if(e>.002)g=over(g,uW+(p+sh*.5-n*off*.55*k-ce)/e);
  if(i==0)c.r=g.r;else if(i==1)c.g=g.g;else c.b=g.b;}
 vec3 gold=vec3(.88,.76,.49);c+=gold*hl*fade*.13;c+=vec3(1.,.9,.65)*exp(-r*9.)*1.6*ss(0.,.05,t)*(1.-ss(.06,.3,t));
 gl_FragColor=vec4(c,1.);}`;

const DURATION = 1450;
const px = v => parseFloat(v) || 0;

// Paint what is on screen: boxes, simple gradients, images, icons and words.
function paintPage(g, vw, vh) {
  g.fillStyle = getComputedStyle(document.body).backgroundColor; g.fillRect(0, 0, vw, vh);
  const later = [];
  const word = (node, cs) => {
    const text = node.nodeValue; if (!text.trim()) return;
    const range = document.createRange(); let color = cs.webkitTextFillColor || cs.color;
    if (/, 0\)$/.test(color)) { // gradient text: use its first colour
      let host = node.parentElement; while (host && getComputedStyle(host).backgroundImage === 'none') host = host.parentElement;
      color = host && getComputedStyle(host).backgroundImage.match(/rgba?\([^)]+\)/)?.[0] || '#f0ede8';
    }
    g.fillStyle = color; g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    const m = g.measureText('Hg'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
    for (const hit of text.matchAll(/\S+/g)) {
      range.setStart(node, hit.index); range.setEnd(node, hit.index + hit[0].length);
      const r = range.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > vh) continue;
      g.fillText(cs.textTransform === 'uppercase' ? hit[0].toUpperCase() : hit[0], r.left, r.top + r.height * up / (up + down));
    }
  };
  const icon = (svg, cs) => {
    for (const shape of svg.querySelectorAll('path,circle,rect,line')) {
      const s = getComputedStyle(shape), m = shape.getScreenCTM(); if (!m) continue;
      const at = n => shape[n].baseVal.value; let path;
      if (shape.tagName === 'path') path = new Path2D(shape.getAttribute('d'));
      else { path = new Path2D(); if (shape.tagName === 'circle') path.arc(at('cx'), at('cy'), at('r'), 0, 7); else if (shape.tagName === 'line') { path.moveTo(at('x1'), at('y1')); path.lineTo(at('x2'), at('y2')); } else path.roundRect(at('x'), at('y'), at('width'), at('height'), at('rx')); }
      g.save(); g.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      if (s.fill !== 'none') { g.fillStyle = s.fill; g.fill(path); }
      if (s.stroke !== 'none') { g.strokeStyle = s.stroke; g.lineWidth = px(s.strokeWidth); g.lineCap = s.strokeLinecap; g.lineJoin = s.strokeLinejoin; g.stroke(path); }
      g.restore();
    }
  };
  const walk = (el, top) => {
    if (el.matches('script,style,dialog,noscript,.sr-only')) return;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < .02) return;
    if (cs.position === 'fixed' && !top) { later.push(el); return; }
    const r = el.getBoundingClientRect(), shown = r.width && r.height && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
    if (!shown && r.height && cs.overflow !== 'visible') return;
    g.save(); g.globalAlpha *= Number(cs.opacity);
    if (shown) {
      const radius = Math.min(px(cs.borderTopLeftRadius) * (/%/.test(cs.borderTopLeftRadius) ? r.width / 100 : 1), r.width / 2, r.height / 2);
      const shape = () => { g.beginPath(); g.roundRect(r.left, r.top, r.width, r.height, radius); };
      // Blurred glass bars hide what scrolls beneath them.
      if (cs.backdropFilter && cs.backdropFilter !== 'none') { shape(); g.save(); g.globalAlpha *= .86; g.fillStyle = getComputedStyle(document.body).backgroundColor; g.fill(); g.restore(); }
      if (!/, 0\)$/.test(cs.backgroundColor)) { shape(); g.fillStyle = cs.backgroundColor; g.fill(); }
      const line = cs.backgroundImage.match(/^linear-gradient\((?:(\d+)deg|to right)?,? ?(.*)\)$/), stops = line && !cs.webkitBackgroundClip?.includes('text') ? line[2].match(/(rgba?\([^)]+\)|color\([^)]+\))( [\d.]+%)?/g) : null;
      if (stops?.length > 1) {
        const across = line[1] === '90' || cs.backgroundImage.includes('to right'), f = across ? g.createLinearGradient(r.left, 0, r.right, 0) : g.createLinearGradient(0, r.top, 0, r.bottom);
        try { stops.forEach((s, i) => { const at = s.match(/ ([\d.]+)%$/); f.addColorStop(at ? Math.min(1, at[1] / 100) : i / (stops.length - 1), s.replace(/ [\d.]+%$/, '')); }); shape(); g.fillStyle = f; g.fill(); } catch { /* unusual colour syntax: leave the plain background */ }
      }
      if (el.matches('.hero, .hero-glow')) { // the warm light behind the logo
        const own = el.matches('.hero-glow'), x = own ? r.left + r.width / 2 : r.left + r.width * px(cs.getPropertyValue('--mx')) / 100, y = own ? r.top + r.height / 2 : r.top + r.height * px(cs.getPropertyValue('--my')) / 100, reach = own ? r.width * .46 : 400;
        const f = g.createRadialGradient(x, y, 0, x, y, reach); f.addColorStop(0, own ? 'rgba(201,168,76,.22)' : 'rgba(201,168,76,.3)'); f.addColorStop(1, 'rgba(201,168,76,0)'); g.fillStyle = f; g.fillRect(x - reach, y - reach, reach * 2, reach * 2);
      }
      if (cs.overflow !== 'visible') { shape(); g.clip(); }
      if (el.tagName === 'IMG' && el.complete && el.naturalWidth) {
        const k = (cs.objectFit === 'cover' ? Math.max : Math.min)(r.width / el.naturalWidth, r.height / el.naturalHeight), w = cs.objectFit === 'fill' ? r.width : el.naturalWidth * k, h = cs.objectFit === 'fill' ? r.height : el.naturalHeight * k;
        g.drawImage(el, r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
      }
      const b = px(cs.borderTopWidth); if (b && cs.borderTopStyle !== 'none') { g.beginPath(); if (px(cs.borderLeftWidth)) g.roundRect(r.left + b / 2, r.top + b / 2, r.width - b, r.height - b, radius); else { g.moveTo(r.left, r.top + b / 2); g.lineTo(r.right, r.top + b / 2); if (px(cs.borderBottomWidth)) { g.moveTo(r.left, r.bottom - b / 2); g.lineTo(r.right, r.bottom - b / 2); } } g.strokeStyle = cs.borderTopColor; g.lineWidth = b; g.stroke(); }
    }
    if (el.tagName === 'svg') { if (shown) icon(el, cs); }
    else for (const n of el.childNodes) if (n.nodeType === 1) walk(n); else if (n.nodeType === 3 && shown) word(n, cs);
    g.restore();
  };
  walk(document.body, true); later.forEach(el => walk(el, true));
}

export class Roar {
  constructor(canvas) {
    this.canvas = canvas; const gl = this.gl = canvas.getContext('webgl', { antialias: false });
    if (!gl) throw new Error('WebGL unavailable');
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s); }
    gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader failed: ' + gl.getProgramInfoLog(program));
    gl.useProgram(program); this.u = Object.fromEntries(['uPage', 'uWin', 'uRes', 'uO', 'uW', 'uH', 'uT', 'uTime', 'uS', 'uR'].map(n => [n, gl.getUniformLocation(program, n)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.textures = [gl.createTexture(), gl.createTexture()]; gl.uniform1i(this.u.uPage, 0); gl.uniform1i(this.u.uWin, 1);
  }
  load(unit, source) {
    const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.textures[unit]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  // Take the picture of the page before anything covers it.
  capture() {
    const w = innerWidth, h = innerHeight, k = this.k = Math.min(devicePixelRatio || 1, w < 768 ? 2 : 1.5), shot = document.createElement('canvas');
    this.view = { w, h }; this.canvas.width = shot.width = Math.round(w * k); this.canvas.height = shot.height = Math.round(h * k);
    const g = shot.getContext('2d'); g.scale(k, k); paintPage(g, w, h); this.load(0, shot);
  }
  play(face, rect, origin, opening) {
    const { gl, u, k, canvas } = this, W = canvas.width, H = canvas.height; this.load(1, face);
    gl.viewport(0, 0, W, H); gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uO, origin.x * k, origin.y * k);
    gl.uniform2f(u.uW, (rect.left + rect.width / 2) * k, (rect.top + rect.height / 2) * k); gl.uniform2f(u.uH, rect.width * k / 2, rect.height * k / 2);
    gl.uniform1f(u.uS, Math.min(W, H)); gl.uniform1f(u.uR, 18 * k);
    const ms = opening ? DURATION : DURATION * .6;
    return new Promise(resolve => {
      let start; const draw = now => {
        start ??= now; const q = Math.min(1, (now - start) / ms), t = opening ? q : 1 - q;
        gl.uniform1f(u.uT, t); gl.uniform1f(u.uTime, t * DURATION / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); canvas.style.opacity = 1;
        if (q < 1 && !gl.isContextLost()) requestAnimationFrame(draw); else resolve();
      }; requestAnimationFrame(draw);
    });
  }
}
