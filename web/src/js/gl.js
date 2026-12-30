// A fragment shader on a canvas: sized to its box, drawn only while it is on screen,
// and scaled down by itself if the device cannot keep up. Returns null where WebGL is missing.
import { reduced } from './dom.js';

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

export function mountShader(canvas, frag, opts) {
  opts = opts || {};
  let gl = null;
  try { gl = canvas.getContext('webgl', { alpha: !!opts.alpha, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return null;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}, u = (name) => (name in U ? U[name] : (U[name] = gl.getUniformLocation(prog, name)));

  let scale = 1, w = 0, hgt = 0, raf = 0, seen = true, on = false, dead = false, slow = 0, frames = 0, last = 0;
  const t0 = performance.now(), maxDpr = opts.maxDpr || 2;
  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr) * scale;
    const cw = Math.max(1, Math.round(canvas.clientWidth * dpr)), ch = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (cw !== w || ch !== hgt) { w = canvas.width = cw; hgt = canvas.height = ch; gl.viewport(0, 0, w, hgt); }
  }
  function draw(now) {
    if (dead) return;
    size();
    const vals = opts.uniforms ? opts.uniforms(w, hgt) : {};
    gl.uniform2f(u('uRes'), w, hgt);
    gl.uniform1f(u('uTime'), reduced() ? (opts.still || 4) : ((now || performance.now()) - t0) / 1000);
    for (const k in vals) { const v = vals[k], l = u(k); if (l == null) continue; if (Array.isArray(v)) { if (v.length === 4) gl.uniform4f(l, v[0], v[1], v[2], v[3]); else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]); else gl.uniform2f(l, v[0], v[1]); } else gl.uniform1f(l, v); }
    if (opts.alpha) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(now) {
    raf = 0; if (!on || !seen || dead) return;
    // if frames keep arriving late, draw fewer pixels
    if (last) { const dt = now - last; if (dt < 200) { frames++; if (dt > 26) slow++; if (frames >= 40) { if (slow > 24 && scale > 0.5) { scale = Math.max(0.5, scale * 0.75); } frames = 0; slow = 0; } } }
    last = now; draw(now);
    raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (on && seen && !raf && !dead) { last = 0; if (reduced()) draw(); else raf = requestAnimationFrame(loop); } };
  let io = null; try { io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; kick(); }); io.observe(canvas); } catch (e) { /* always on */ }
  let ro = null; try { ro = new ResizeObserver(() => { if (on && (reduced() || !raf)) draw(); }); ro.observe(canvas); } catch (e) { /* no resize watch */ }
  const vis = () => { if (document.visibilityState === 'visible') kick(); }; document.addEventListener('visibilitychange', vis);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; canvas.dataset.lost = '1'; opts.onLost && opts.onLost(); });
  // one picture the shader can read, such as the headline drawn on a 2D canvas
  let tex = null;
  function texture(name, source) {
    if (dead) return false;
    try {
      if (!tex) { tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.uniform1i(u(name), 0); return true;
    } catch (e) { return false; }
  }
  return {
    texture,
    start() { on = true; kick(); },
    stop() { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    draw: () => draw(),
    time: () => (performance.now() - t0) / 1000,
    get scale() { return scale; },
  };
}
