// The page's renderer: WebGL 2, no library. Two-tone light, an ink line, one soft sun shadow, painted sky, grass that leans
// in the wind, lamps, glows and sparks. Draws the shape list from draw.js, many copies at a time.
import { MESHES, MESH_NAMES } from './mesh.js';
import { drawLevel, drawThings } from './draw.js';
import { hourOf, rgb, mix } from './look.js';
import { camera, ortho } from './camera.js';
import { hash2, noise } from './math.js';

const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform mat4 VP, SP; uniform vec3 eye, sun, light, shade, haze, ink, focus; uniform vec4 lampP[12], lampC[12]; uniform float fog, time, lampK; uniform int lampN;
`;
const LIGHT = `uniform highp sampler2DShadow shadow; in vec4 sh; out vec4 o;
float sunny(vec3 n){ vec3 p=sh.xyz*.5+.5; if(p.x<.01||p.x>.99||p.y<.01||p.y>.99||p.z>.999) return 1.; float s=0.,b=.0014+.002*(1.-max(0.,dot(n,sun))); for(int i=0;i<4;i++){ vec2 d=vec2(float(i&1)-.5,float(i>>1)-.5)*.0011; s+=texture(shadow,vec3(p.xy+d,p.z-b)); } return s*.25; }
vec3 lit(vec3 c, vec3 n, vec3 p, float glow, float soft){
  float d=dot(n,sun), a=soft>.5?smoothstep(-.25,.5,d):smoothstep(.02,.14,d); a*=mix(.12,1.,sunny(n));
  vec3 r=c*mix(shade,light,a);
  for(int i=0;i<lampN;i++){ vec3 v=lampP[i].xyz-p; float l=length(v), k=max(0.,1.-l/lampP[i].w); k*=k; r+=c*lampC[i].rgb*k*lampK*(.45+.55*max(0.,dot(v/max(l,.01),n))); }
  r=mix(r,c*1.08,glow); float f=1.-exp(-max(0.,distance(p,eye)-14.)*fog); return mix(r,haze,f*(1.-glow*.6)); }
`;
const SH = `out vec4 sh; `;
const INST = `layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec4 r0; layout(location=3) in vec4 r1; layout(location=4) in vec4 r2; layout(location=5) in vec4 col; layout(location=6) in vec4 ex;
vec3 place(vec3 p){ vec4 q=vec4(p,1.); vec3 w=vec3(dot(r0,q),dot(r1,q),dot(r2,q)); float s=ex.y*max(0.,w.y-r1.w+.6)*.05; w.x+=sin(time*1.3+w.x*.35+w.z*.2)*s; w.z+=cos(time*1.1+w.z*.4)*s*.6; return w; }
vec3 turnN(vec3 n){ vec3 s=vec3(r0.x*r0.x+r1.x*r1.x+r2.x*r2.x, r0.y*r0.y+r1.y*r1.y+r2.y*r2.y, r0.z*r0.z+r1.z*r1.z+r2.z*r2.z); n/=s; return normalize(vec3(dot(r0.xyz,n),dot(r1.xyz,n),dot(r2.xyz,n))); }
`;
const PROG = {
  shape: [HEAD + SH + INST + `out vec3 vc, vn, vp; out float vg; void main(){ vp=place(pos); vn=turnN(nor); vc=col.rgb; vg=col.a; sh=SP*vec4(vp+vn*.03,1.); gl_Position=VP*vec4(vp,1.); }`,
    HEAD + LIGHT + `in vec3 vc, vn, vp; in float vg; void main(){ vec3 n=normalize(vn); vec3 c=lit(vc,n,vp,vg,0.); float rim=pow(1.-max(0.,dot(n,normalize(eye-vp))),3.)*.16*(1.-vg); o=vec4(c+light*rim*max(0.,n.y*.5+.5),1.); }`],
  ink: [HEAD + INST + `out float a; void main(){ vec3 p=place(pos), n=turnN(length(pos)>.01?normalize(pos):nor); vec4 c=VP*vec4(p,1.); float d=c.w; vec3 q=p+n*ex.x*(.012+min(d,60.)*.0011); gl_Position=VP*vec4(q,1.); a=d; if(ex.x<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
    HEAD + `in float a; out vec4 o; void main(){ float f=1.-exp(-max(0.,a-14.)*fog*1.6); o=vec4(mix(ink,haze,f),1.); }`],
  cast: [HEAD + INST + `void main(){ gl_Position=SP*vec4(place(pos),1.); }`, HEAD + `out vec4 o; void main(){ o=vec4(1.); }`],
  land: [HEAD + SH + `layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec3 c; out vec3 vc,vn,vp; void main(){ vp=pos; vn=nor; vc=c; sh=SP*vec4(pos+nor*.04,1.); gl_Position=VP*vec4(pos,1.); }`,
    HEAD + LIGHT + `in vec3 vc,vn,vp; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); } float nz(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ float far=smoothstep(40.,10.,distance(vp,eye)); float b=nz(vp.xz*vec2(.9,2.6)+nz(vp.xz*.4)*3.); vec3 c=vc*(1.+(smoothstep(.45,.6,b)-.5)*.07*far); o=vec4(lit(c,normalize(vn),vp,0.,1.),1.); }`],
  blade: [HEAD + SH + `layout(location=0) in vec4 at; layout(location=1) in vec4 c; uniform vec4 push[8]; uniform int pushN; out vec3 vc,vp; void main(){ int i=gl_VertexID; float h=i==4?1.:i>=2?.55:0., s=(i==4?0.:(i%2==0?-1.:1.))*mix(1.,.65,h); float a=at.w; vec3 p=at.xyz; float d=distance(p.xz,focus.xz), k=smoothstep(34.,20.,d)*c.a; vec2 w=vec2(sin(time*1.6+p.x*.5+p.z*.3),cos(time*1.2+p.z*.45))*.16; for(int j=0;j<pushN;j++){ vec2 v=p.xz-push[j].xz; float l=length(v); w+=v/max(l,.05)*max(0.,1.-l/push[j].w)*.6; }
    p+=vec3(cos(a)*s*.05,h*.42*k,sin(a)*s*.05)*vec3(k,1.,k); p.xz+=w*h*h*k; vc=c.rgb*(.82+h*.36); vp=p; sh=SP*vec4(p+vec3(0,.05,0),1.); gl_Position=VP*vec4(p,1.); }`,
    HEAD + LIGHT + `in vec3 vc,vp; void main(){ o=vec4(lit(vc,vec3(0,1,0),vp,0.,1.),1.); }`],
  sky: [`#version 300 es
  out vec2 u; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); u=p; gl_Position=vec4(p,.99999,1.); }`,
    HEAD + `uniform vec3 F,R,U,top,low; uniform vec2 fv; uniform float stars; in vec2 u; out vec4 o; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); } float nz(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ vec3 d=normalize(F+R*u.x*fv.x+U*u.y*fv.y); vec3 c=mix(low,top,smoothstep(-.02,.6,d.y)); float s=dot(d,sun); c+=light*(smoothstep(.9985,.999,s)*.7+pow(max(0.,s),24.)*.22);
    if(d.y>.02){ vec2 p=d.xz/(d.y+.16)*1.15+time*.004; float n=nz(p*1.4)*.6+nz(p*3.1)*.3+nz(p*6.3)*.1; float k=smoothstep(.52,.6,n)*smoothstep(.02,.2,d.y); vec3 cl=mix(mix(low,light,.35),light,smoothstep(.56,.72,n)*.7); c=mix(c,cl,k*(.62-stars*.42)); vec2 q=floor(d.xz/(d.y+.3)*130.); c+=step(.9965,h(q))*stars*(.5+.5*sin(time*2.+h(q+3.)*40.))*(1.-k); } o=vec4(c,1.); }`],
  water: [HEAD + `uniform vec2 plane; out vec3 vp; void main(){ vec2 p=vec2(gl_VertexID%2==0?-1.:1.,gl_VertexID/2==0?-1.:1.)*plane.y; vp=vec3(p.x,plane.x,p.y); gl_Position=VP*vec4(vp,1.); }`,
    HEAD + `uniform vec3 top,low; in vec3 vp; out vec4 o; void main(){ vec2 p=vp.xz; float w=sin(p.x*1.1+time*.9+sin(p.y*.7+time*.5)*1.3)*sin(p.y*1.3-time*.7); vec3 v=normalize(eye-vp); float f=pow(1.-max(0.,v.y),3.); vec3 c=mix(vec3(.16,.42,.46)*mix(shade,light,.7)*1.3,mix(low,top,.4),.25+f*.6); c+=light*smoothstep(.86,.9,w)*.25; float g=1.-exp(-max(0.,distance(vp,eye)-14.)*fog); o=vec4(mix(c,haze,g),.8); }`],
  dot: [HEAD + `layout(location=0) in vec4 at; layout(location=1) in vec4 c; uniform vec3 R,U; out vec2 u; out vec4 vc; void main(){ u=vec2(gl_VertexID%2==0?-1.:1.,gl_VertexID/2==0?-1.:1.); vc=c; gl_Position=VP*vec4(at.xyz+(R*u.x+U*u.y)*at.w,1.); }`,
    HEAD + `in vec2 u; in vec4 vc; out vec4 o; void main(){ float d=length(u); if(d>1.) discard; float a=vc.a>1.?smoothstep(1.,.75,d):pow(1.-d,2.2); o=vec4(vc.rgb*a*min(vc.a,1.),0.); }`],
};

export function renderer(canvas, { quality = 1 } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) throw new Error('This browser has no WebGL 2, which the game needs to draw.');
  const progs = {}; for (const n in PROG) {
    const p = gl.createProgram(); PROG[n].forEach((src, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${n} shader: ${gl.getShaderInfoLog(s)}`); gl.attachShader(p, s); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${n}: ${gl.getProgramInfoLog(p)}`);
    const u = {}; for (let i = 0, k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < k; i++) { const a = gl.getActiveUniform(p, i), nm = a.name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, a.name); } progs[n] = { p, u };
  }
  const buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (d) gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; };
  const attr = (i, n, stride, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off); if (div) gl.vertexAttribDivisor(i, 1); };
  const geo = {}; for (const n of MESH_NAMES) geo[n] = { pos: buf(MESHES[n].pos), nor: buf(MESHES[n].nor), n: MESHES[n].n };
  const batch = name => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, geo[name].pos); attr(0, 3, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, geo[name].nor); attr(1, 3, 0, 0); const b = buf(); for (let i = 0; i < 5; i++) attr(2 + i, 4, 80, i * 16, 1); gl.bindVertexArray(null); return { v, b, count: 0, n: geo[name].n, data: new Float32Array(20 * 64) }; };
  const moving = {}, fixed = {}; for (const n of MESH_NAMES) { moving[n] = batch(n); fixed[n] = batch(n); }
  function fill(set, list, usage) {
    for (const n of MESH_NAMES) set[n].count = 0;
    for (const q of list) { const b = set[q.m]; if (!b) continue; let o = b.count * 20; if (o + 20 > b.data.length) { const d = new Float32Array(b.data.length * 2); d.set(b.data); b.data = d; } const d = b.data; for (let i = 0; i < 12; i++) d[o + i] = q.M[i]; d[o + 12] = q.c[0]; d[o + 13] = q.c[1]; d[o + 14] = q.c[2]; d[o + 15] = q.glow; d[o + 16] = q.ink; d[o + 17] = q.sway; d[o + 18] = q.seed; b.count++; }
    for (const n of MESH_NAMES) { const b = set[n]; if (b.count) { gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.bufferData(gl.ARRAY_BUFFER, b.data.subarray(0, b.count * 20), usage); } }
  }
  const drawSet = set => { for (const n of MESH_NAMES) { const b = set[n]; if (!b.count) continue; gl.bindVertexArray(b.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, b.n, b.count); } };
  const SZ = quality > 0.7 ? 2048 : 1024, st = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, st); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SZ, SZ, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, st, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const land = { v: gl.createVertexArray(), b: null, i: null, n: 0 }, grass = { v: gl.createVertexArray(), n: 0, b: null }, dots = { v: gl.createVertexArray(), b: null, data: new Float32Array(8 * 700) };
  gl.bindVertexArray(dots.v); dots.b = buf(); attr(0, 4, 32, 0, 1); attr(1, 4, 32, 16, 1); gl.bindVertexArray(null); const empty = gl.createVertexArray();
  let L = null, H = null, sparks = [], shake = 0, last = 0;

  function setLevel(level) {
    L = level; H = hourOf(L.look); fill(fixed, drawLevel(L), gl.STATIC_DRAW); const G = L.ground; land.n = grass.n = 0; sparks = []; if (G.none) return;
    const h = Math.ceil(G.half), n = 2 * h + 1, V = new Float32Array(n * n * 9), I = new Uint32Array((n - 1) * (n - 1) * 6), tint = G.color ? rgb(G.color) : null, c = v => Math.max(-G.half, Math.min(G.half, v)); let o = 0;
    const colour = (x, z) => { const k = noise(x / 7, z / 7, 3) * 0.75 + hash2(x, z, 8) * 0.25; return tint ? mix(tint, [0.2, 0.15, 0.25], (k - 0.3) * 0.3) : mix(H.grass[0], H.grass[1], k); };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = c(i - h), z = c(j - h), a = G.at(c(x - 1), z) - G.at(c(x + 1), z), b = G.at(x, c(z - 1)) - G.at(x, c(z + 1)), l = Math.hypot(a, 2, b), q = colour(x, z), wet = G.water !== null && G.at(x, z) < G.water + 0.25; V.set([x, G.at(x, z), z, a / l, 2 / l, b / l, ...(wet ? mix(q, [0.85, 0.75, 0.55], 0.65) : q)], o); o += 9; }
    o = 0; for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; I.set([a, a + 1, b + 1, a, b + 1, b], o); o += 6; }
    gl.bindVertexArray(land.v); if (land.b) { gl.deleteBuffer(land.b); gl.deleteBuffer(land.i); } land.b = buf(V); attr(0, 3, 36, 0); attr(1, 3, 36, 12); attr(2, 3, 36, 24); land.i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, land.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); land.n = I.length; gl.bindVertexArray(null);
    const want = tint && !(L.ground.grass > 1) ? 0 : Math.round(Math.min(60000, G.size * G.size * 9) * quality * Math.min(1, G.grass)), D = new Float32Array(want * 8); let m = 0;
    for (let i = 0; i < want; i++) { const x = (hash2(i, 1, 21) - 0.5) * G.size, z = (hash2(i, 2, 22) - 0.5) * G.size, k = noise(x / 5, z / 5, 31); if (k < 0.34) continue; const y = G.at(x, z); if (G.water !== null && y < G.water + 0.2) continue; if (L.solids.some(s => !s.hidden && x > s.x0 - 0.1 && x < s.x1 + 0.1 && z > s.z0 - 0.1 && z < s.z1 + 0.1 && s.y0 < y + 0.6)) continue; const q = colour(Math.round(x), Math.round(z)), b = 1.02 + hash2(i, 5, 2) * 0.14; D.set([x, y - 0.02, z, hash2(i, 3, 23) * 3.14, q[0] * b, q[1] * b, q[2] * b, 0.5 + k * 0.9], m * 8); m++; }
    gl.bindVertexArray(grass.v); if (grass.b) gl.deleteBuffer(grass.b); grass.b = buf(D.subarray(0, m * 8)); attr(0, 4, 32, 0, 1); attr(1, 4, 32, 16, 1); grass.n = m; gl.bindVertexArray(null);
  }
  function burst(x, y, z, c, n = 12, v = 4, up = 2, life = 0.6, size = 0.09) { c = rgb(c); for (let i = 0; i < n && sparks.length < 420; i++) { const a = Math.random() * 6.28, r = Math.random() * v; sparks.push({ x, y, z, vx: Math.cos(a) * r, vy: up + Math.random() * v * 0.7, vz: Math.sin(a) * r, c, t: 0, life: life * (0.6 + Math.random() * 0.7), size: size * (0.6 + Math.random() * 0.8) }); } }
  function uniforms(name, cam, SP, lights, focus, t) {
    const { p, u } = progs[name]; gl.useProgram(p); const v3 = (n, v) => u[n] && gl.uniform3fv(u[n], v);
    if (u.VP) gl.uniformMatrix4fv(u.VP, false, cam.vp); if (u.SP) gl.uniformMatrix4fv(u.SP, false, SP); v3('eye', cam.eye); v3('sun', H.sun); v3('light', H.light); v3('shade', H.shade); v3('haze', H.haze); v3('ink', H.ink); v3('focus', focus); v3('R', cam.r); v3('U', cam.u); v3('F', cam.f); v3('top', H.sky[0]); v3('low', H.sky[1]);
    if (u.fog) gl.uniform1f(u.fog, H.fog); if (u.time) gl.uniform1f(u.time, t); if (u.lampK) gl.uniform1f(u.lampK, H.lamp); if (u.stars) gl.uniform1f(u.stars, H.stars); if (u.shadow) gl.uniform1i(u.shadow, 0);
    if (u.lampN) { gl.uniform1i(u.lampN, lights.length); if (lights.length) { gl.uniform4fv(u.lampP, lights.flatMap(l => [l.x, l.y, l.z, l.r])); gl.uniform4fv(u.lampC, lights.flatMap(l => [...l.c, 1])); } } return u;
  }
  function frame(def, S, prev, a, t, o = {}) {
    const level = def.levels[S.level]; if (level !== L) setLevel(level); const dt = Math.min(0.05, Math.max(0, t - last)); last = t;
    const w = canvas.width, h = canvas.height, { list, lights, places } = drawThings(def, S, prev, a, t), focus = o.focus || { x: level.spawn[0][0], y: level.spawn[0][1], z: level.spawn[0][2] };
    if (o.extra) list.push(...o.extra); fill(moving, list, gl.STREAM_DRAW); shake = Math.max(0, shake - dt * 3); const jig = o.still ? 0 : shake * shake * 0.35, at = { x: focus.x + Math.sin(t * 71) * jig, y: focus.y + Math.sin(t * 83) * jig, z: focus.z };
    const cam = o.cam || camera(def.view, level.look, at, { aspect: w / h, yaw: o.yaw, pitch: o.pitch, zoom: o.zoom }); if (!level.ground.none && !o.cam) { const g = level.ground.at(cam.eye[0], cam.eye[2]) + 0.6; if (cam.eye[1] < g && g > -500) Object.assign(cam, camera(def.view, level.look, at, { aspect: w / h, yaw: o.yaw, pitch: Math.min(1.4, (o.pitch ?? 0.36) + (g - cam.eye[1]) * 0.09), zoom: o.zoom })); }
    const near = lights.map(l => ({ ...l, d: (l.x - focus.x) ** 2 + (l.z - focus.z) ** 2 })).sort((p, q) => p.d - q.d).slice(0, 12), R = def.view === 'third' ? 30 : 26, sc = [Math.round(focus.x), Math.round(focus.y), Math.round(focus.z)], SP = ortho(sc, H.sun, R, 70), F = [focus.x, focus.y, focus.z];
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SZ, SZ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.cullFace(gl.BACK); uniforms('cast', cam, SP, near, F, t); drawSet(fixed); drawSet(moving);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, st);
    uniforms('shape', cam, SP, near, F, t); drawSet(fixed); drawSet(moving); if (land.n) { uniforms('land', cam, SP, near, F, t); gl.bindVertexArray(land.v); gl.drawElements(gl.TRIANGLES, land.n, gl.UNSIGNED_INT, 0); }
    if (grass.n) { const u = uniforms('blade', cam, SP, near, F, t); gl.disable(gl.CULL_FACE); const ps = S.ents.filter(e => def.kinds[e.kind].body === 'actor').slice(0, 8); gl.uniform1i(u.pushN, ps.length); if (ps.length) gl.uniform4fv(u.push, ps.flatMap(e => { const p = places.get(e.id) || e; return [p.x, p.y, p.z, 0.95]; })); gl.bindVertexArray(grass.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 5, grass.n); gl.enable(gl.CULL_FACE); }
    gl.cullFace(gl.FRONT); uniforms('ink', cam, SP, near, F, t); drawSet(fixed); drawSet(moving); gl.cullFace(gl.BACK);
    const us = uniforms('sky', cam, SP, near, F, t); gl.uniform2f(us.fv, cam.tan * cam.aspect, cam.tan); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND); gl.depthMask(false); if (level.ground.water !== null) { gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); const u = uniforms('water', cam, SP, near, F, t); gl.disable(gl.CULL_FACE); gl.uniform2f(u.plane, level.ground.water, 220); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.CULL_FACE); }
    let n = 0; const D = dots.data, dot = (x, y, z, s, c, k) => { if (n < 700) D.set([x, y, z, s, c[0], c[1], c[2], k], n++ * 8); }; for (const l of lights) { const f = Math.exp(-Math.hypot(l.x - cam.eye[0], l.z - cam.eye[2]) * H.fog); dot(l.x, l.y, l.z, l.r * 0.3, l.c, 0.32 * Math.min(1.2, H.lamp) * f); }
    for (const s of sparks) { s.t += dt; s.vy -= 7 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const k = 1 - s.t / s.life; if (k > 0) dot(s.x, s.y, s.z, s.size * (0.4 + k * 0.6), s.c, 1.5); } sparks = sparks.filter(s => s.t < s.life);
    if (n) { uniforms('dot', cam, SP, near, F, t); gl.disable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(dots.v); gl.bindBuffer(gl.ARRAY_BUFFER, dots.b); gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, n * 8), gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    return { cam, places, screen: (x, y, z) => { const v = cam.vp, W = v[3] * x + v[7] * y + v[11] * z + v[15]; return W <= 0.1 ? null : [((v[0] * x + v[4] * y + v[8] * z + v[12]) / W + 1) / 2, (1 - (v[1] * x + v[5] * y + v[9] * z + v[13]) / W) / 2]; } };
  }
  return { gl, frame, burst, shake: k => { shake = Math.min(1, shake + k); }, reset: () => { L = null; } };
}
