// The hero's thermal camera: the heading is the heat source, the pointer leaves warmth that spreads and cools.
const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D word, trail, halo; uniform vec2 res; uniform float time, warm;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return n(p)*.55 + n(p*2.1+7.)*.3 + n(p*4.3+3.)*.15; }
vec3 lut(float t){
  vec3 c = mix(vec3(.022,.095,.112), vec3(.035,.29,.315), smoothstep(0.,.24,t));
  c = mix(c, vec3(.40,.10,.17), smoothstep(.24,.42,t));
  c = mix(c, vec3(.89,.24,.10), smoothstep(.40,.58,t));
  c = mix(c, vec3(1.,.68,.20), smoothstep(.56,.78,t));
  return mix(c, vec3(1.,.965,.87), smoothstep(.76,1.,t));
}
void main(){
  vec2 a = vec2(res.x/res.y,1.), q = uv*a;
  vec2 bend = (vec2(n(q*3.+time*.25), n(q*3.-time*.22+9.))-.5)*.014;
  float aura = texture(halo, uv+bend).r;
  float w = texture(word, uv+bend*.12).r;
  // keep the copy at the bottom readable when someone waves over it
  float tr = texture(trail, uv+bend).r * mix(.3,1.,smoothstep(.12,.36,uv.y));
  float air = aura*(.62+fbm(q*1.6+vec2(time*.06,-time*.09))*.3)*warm + tr*.72;
  float core = smoothstep(.28,.72,fbm(q*1.5+vec2(-time*.08,time*.05)));
  float body = (.48 + core*.4)*warm + .03 + tr*.36;
  // glass: a thin catch of light along the upper edges, cooler parts let the room through
  vec2 e = 2.5/res;
  float edge = max(0., textureLod(word, uv+vec2(e.x,-e.y), 1.2).r - textureLod(word, uv+vec2(-e.x,e.y), 1.2).r);
  float solid = mix(.7,1.,smoothstep(.4,.62,body));
  vec4 glass = vec4(lut(body)*solid + edge*vec3(1.,.9,.75)*.42, solid);
  float hot = smoothstep(.08,.62,air);
  vec4 outside = vec4(lut(.2+air*.8), 1.)*hot;
  vec4 c = mix(outside, glass, w);
  c.rgb += (h(gl_FragCoord.xy+fract(time))-.5)*.03*c.a;
  o = c;
}`;

export function heat(canvas, heading, still) {
  const gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) return; // the plain CSS heading stays
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "p");
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = k => gl.getUniformLocation(prog, k);
  const uRes = u("res"), uTime = u("time"), uWarm = u("warm");
  gl.uniform1i(u("word"), 0); gl.uniform1i(u("trail"), 1); gl.uniform1i(u("halo"), 2);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const texture = (unit, min) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  texture(0, gl.LINEAR_MIPMAP_LINEAR); texture(1, gl.LINEAR); texture(2, gl.LINEAR);

  const word = document.createElement("canvas"), trail = document.createElement("canvas");
  const glow = document.createElement("canvas");
  let box, frame = 0, seen = true;
  const start = performance.now(), points = [], LIFE = 3.6;

  function layout() {
    box = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 1.5);
    canvas.width = word.width = Math.round(box.width * dpr); canvas.height = word.height = Math.round(box.height * dpr);
    trail.width = 256; trail.height = Math.round(256 * box.height / box.width);
    const g = word.getContext("2d"), cs = getComputedStyle(heading), range = document.createRange();
    range.selectNodeContents(heading);
    const r = range.getBoundingClientRect();
    g.scale(dpr, dpr); g.fillStyle = "#000"; g.fillRect(0, 0, box.width, box.height);
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.fillStyle = "#fff"; g.textAlign = "center";
    const m = g.measureText(heading.textContent);
    g.fillText(heading.textContent, r.left - box.left + r.width / 2, r.top - box.top + (r.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, word); gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, blurred());
  }
  // the aura: a tiny copy of the word, box-blurred three times (canvas filter is missing in Safari)
  function blurred() {
    const w = glow.width = 200, h = glow.height = Math.max(1, Math.round(200 * box.height / box.width)), g = glow.getContext("2d", { willReadFrequently: true });
    g.drawImage(word, 0, 0, w, h);
    const im = g.getImageData(0, 0, w, h);
    let src = Float32Array.from({ length: w * h }, (_, i) => im.data[i * 4]);
    const R = 9, pass = (count, len, at) => {
      const out = new Float32Array(w * h);
      for (let c = 0; c < count; c++) for (let i = 0; i < len; i++) {
        let sum = 0; for (let k = -R; k <= R; k++) if (i + k >= 0 && i + k < len) sum += src[at(c, i + k)];
        out[at(c, i)] = sum / (R * 2 + 1);
      }
      src = out;
    };
    for (let n = 0; n < 3; n++) { pass(h, w, (y, x) => y * w + x); pass(w, h, (x, y) => y * w + x); }
    for (let i = 0; i < src.length; i++) im.data[i * 4] = src[i];
    g.putImageData(im, 0, 0);
    return glow;
  }
  function render(now) {
    const t = (now - start) / 1000, g = trail.getContext("2d"), W = trail.width, H = trail.height;
    // until someone moves, a slow wanderer keeps the plate warm
    if (!still && (!points.length || points[points.length - 1].idle) && now % 4 < 2)
      points.push({ x: .5 + Math.sin(t * .55) * .4, y: .46 + Math.sin(t * .83 + 1) * .3, t: now, idle: true });
    while (points.length && now - points[0].t > LIFE * 1000) points.shift();
    g.globalCompositeOperation = "source-over"; g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "lighter";
    for (const p of points) {
      const age = (now - p.t) / 1000 / LIFE, R = W * (.035 + age * .06), a = (1 - age) ** 2 * (p.idle ? .1 : .22);
      const s = g.createRadialGradient(p.x * W, p.y * H, 0, p.x * W, p.y * H, R);
      s.addColorStop(0, `rgba(255,255,255,${a})`); s.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = s; g.fillRect(p.x * W - R, p.y * H - R, R * 2, R * 2);
    }
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, trail);
    gl.uniform1f(uTime, t); gl.uniform1f(uWarm, still ? 1 : 1 - Math.exp(-t * 1.6));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(now) { render(now); frame = seen && !still ? requestAnimationFrame(loop) : 0; }

  layout(); loop(performance.now());
  document.documentElement.classList.add("live");
  new ResizeObserver(() => { layout(); render(performance.now()); }).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !frame) loop(performance.now()); }).observe(canvas);
  canvas.addEventListener("webglcontextlost", () => { cancelAnimationFrame(frame); document.documentElement.classList.remove("live"); canvas.hidden = true; });
  if (!still) canvas.parentElement.addEventListener("pointermove", e => {
    const r = canvas.getBoundingClientRect();
    points.push({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, t: performance.now() });
    if (points.length > 260) points.shift();
  }, { passive: true });
}
