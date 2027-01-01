/**
 * The fire around the combo counter: drawn on the graphics card (WebGL), so it's always moving
 * and never repeats. It smolders at 6 words in a row, is fully lit at 9 and grows until 15.
 */
import { COMBO_FULL } from "./comboEffects";

/** How lit the fire is at 5, 6, 7, 8 and 9 words: nothing, a glowing edge, small licks, flames, all of it. */
const LIT = [0, 0.15, 0.42, 0.72, 1];

/**
 * Behavior: Works out how lit the fire is: nothing at 5 words, a glowing edge at 6, all of it from
 *   9.
 * Exceptions: None.
 * Returns: From 0 (out) to 1 (fully lit).
 * Parameters:
 *   combo - how many words in a row
 */
export const litFor = (combo: number) => LIT[Math.min(4, Math.max(0, combo - 5))];
/**
 * Behavior: Works out how tall the fire burns. It grows from 9 words until COMBO_FULL.
 * Exceptions: None.
 * Returns: The size the fire's drawing code uses.
 * Parameters:
 *   combo - how many words in a row
 */
export const sizeFor = (combo: number) => 0.18 + Math.max(0, Math.min(combo, COMBO_FULL) - 9) * 0.0745;

/** Phones draw the fire 30 times a second and a little softer: it looks the same at that size, for a quarter of the work. */
const LIGHT = "(max-width: 767px), (pointer: coarse)";

/** The counter's height (px) the fire was drawn for; it's scaled to match the real one. */
const DRAWN_FOR = 54;
/** Room around the counter for the flames, in the fire's own units. */
const SIDE = 60;
const ABOVE = 175;
const BELOW = 45;

/**
 * R canvas size, B the counter (x, y, width, height from the bottom left), T time, P size,
 * K flare as a word lands, G how lit it is, D pixels per unit.
 * The flames follow the counter's outline: thin below, taller at the sides, tallest on top.
 */
const FRAGMENT = `precision highp float;uniform vec2 R;uniform vec4 B;uniform float T,P,K,G,D;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float v(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*v(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void main(){
 vec2 c=B.xy+B.zw*.5,p=gl_FragCoord.xy/D-c,b=B.zw*.5;
 float up=max(0.,p.y-b.y)/(34.+62.*P);
 vec2 s=p/30.;
 float sway=(v(vec2(s.y*.7-T*1.5,2.))-.5)*up*1.3;
 vec2 u=vec2(s.x+sway,s.y*.6-T*1.7);
 float n=fbm(u+(vec2(v(u*1.3+4.),v(u*1.3+9.))-.5)*.9);
 float lick=v(vec2(s.x*1.15+sway+T*.15,T*.9+s.y*.12));
 float d=box(p,b,14.);
 vec2 dir=normalize(vec2(p.x-clamp(p.x,-b.x+14.,b.x-14.),p.y-clamp(p.y,-b.y+14.,b.y-14.))+1e-4);
 float top=smoothstep(-.1,.95,dir.y);
 float t=mix(mix(7.+3.*P,12.+9.*P,smoothstep(-1.,0.,dir.y)),(34.+62.*P)*(.45+.95*lick),top*(1.-.35*smoothstep(b.x-10.,b.x+16.,abs(p.x))));
 t*=(1.+K*.45)*mix(.2,1.,G);
 float heat=1.02-.5*(1.-G)-max(d,0.)/t+(n-.5)*(1.15+.35*top);
 heat*=smoothstep(-10.,-3.,d);
 float w=.1;
 float a=smoothstep(.14,.26,heat);
 vec3 col=mix(vec3(.80,.13,.05),vec3(.96,.33,.06),smoothstep(.36-w,.36+w,heat));
 col=mix(col,vec3(1.,.58,.10),smoothstep(.58-w,.58+w,heat));
 col=mix(col,vec3(1.,.82,.34),smoothstep(.84-w,.84+w,heat));
 col=mix(col,vec3(1.,.95,.72),smoothstep(1.12-w,1.12+w,heat));
 float g=exp(-max(d,0.)/(16.+16.*P))*(.24+.14*P+.12*K)*(.35+.65*G);vec2 f=gl_FragCoord.xy/D;
 g*=smoothstep(0.,30.,f.x)*smoothstep(0.,30.,R.x-f.x)*smoothstep(0.,30.,f.y);
 vec3 o=col*a+vec3(1.,.36,.08)*g*(1.-a);float al=a+g*.5*(1.-a);
 for(int i=0;i<12;i++){float k=float(i);if(k>1.+3.*G+8.*P)break;float z=h(vec2(k,2.7)),tt=T/(1.2+z)+z*9.,id=floor(tt),q=fract(tt);
  vec2 e=vec2((h(vec2(k,id))-.5)*b.x*2.1+sin(q*6.+k)*6.*q,b.y+q*(60.+90.*P)*(.45+.55*G)*(.6+.6*h(vec2(id,k))));
  float r=(1.-q)*(1.6+1.6*h(vec2(k+3.,id))),m=smoothstep(r+.6,r-.6,length(p-e))*step(.05,q);
  o=mix(o,vec3(1.,.76,.3),m);al=max(al,m);}
 float on=smoothstep(0.,.2,G);gl_FragColor=vec4(o*on,al*on);
}`;
const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const UNIFORMS = ["R", "B", "T", "P", "K", "G", "D"] as const;

export type ComboFire = {
  /** Burn for this many words in a row, around this box (px, relative to the canvas's parent). */
  burn: (combo: number, box: { x: number; y: number; w: number; h: number } | null) => void;
  /** Flare up: a word just landed. */
  flare: () => void;
  stop: () => void;
};

/**
 * Behavior: Sets up the fire on a canvas. Nothing is drawn until burn() is called, and drawing
 *   stops by itself once the fire has gone out.
 * Exceptions: None.
 * Returns: The fire's controls, or null if the browser can't draw it.
 * Parameters:
 *   canvas - where to draw
 */
export function startComboFire(canvas: HTMLCanvasElement): ComboFire | null {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  const program = gl?.createProgram();
  if (!gl || !program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(UNIFORMS.map((u) => [u, gl.getUniformLocation(program, u)]));

  let target = 0;
  let lit = 0;
  let size = sizeFor(0);
  let kick = 0;
  let frame = 0;
  let last = 0;
  const born = performance.now();
  const light = window.matchMedia(LIGHT).matches;

  const draw = (now: number) => {
    if (light && now - last < 30) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const wantLit = litFor(target);
    // Catches gradually, dies down quicker
    lit += (wantLit - lit) * Math.min(1, dt * (wantLit < lit ? 7 : 3.5));
    size += (sizeFor(target) - size) * Math.min(1, dt * 5);
    kick *= 0.03 ** dt;
    gl.uniform1f(at.T, ((now - born) / 1000) % 600);
    gl.uniform1f(at.P, size);
    gl.uniform1f(at.K, kick);
    gl.uniform1f(at.G, lit);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Burnt out: stop drawing until the next combo.
    if (wantLit === 0 && lit < 0.01) {
      lit = 0;
      gl.clear(gl.COLOR_BUFFER_BIT);
      frame = 0;
    } else {
      frame = requestAnimationFrame(draw);
    }
  };

  return {
    burn(combo, box) {
      target = combo;
      if (box) {
        const scale = box.h / DRAWN_FOR;
        const w = box.w / scale;
        const wide = w + SIDE * 2;
        const tall = DRAWN_FOR + ABOVE + BELOW;
        const sharpness = Math.min(light ? 1 : 1.5, window.devicePixelRatio || 1) * scale;
        canvas.style.left = `${box.x - SIDE * scale}px`;
        canvas.style.top = `${box.y - ABOVE * scale}px`;
        canvas.style.width = `${wide * scale}px`;
        canvas.style.height = `${tall * scale}px`;
        const pw = Math.round(wide * sharpness);
        const ph = Math.round(tall * sharpness);
        // Setting the size clears the canvas, so only when it changes.
        if (canvas.width !== pw) canvas.width = pw;
        if (canvas.height !== ph) canvas.height = ph;
        gl.viewport(0, 0, pw, ph);
        gl.uniform2f(at.R, wide, tall);
        gl.uniform4f(at.B, SIDE, BELOW, w, DRAWN_FOR);
        gl.uniform1f(at.D, sharpness);
      }
      if (!frame && litFor(combo) > 0) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    },
    flare() {
      kick = 1;
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
  };
}
