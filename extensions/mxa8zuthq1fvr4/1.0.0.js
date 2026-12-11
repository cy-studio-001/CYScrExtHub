(function(Scratch) {
'use strict';
const VERT_SRC = `#version 300 es
precision highp float;
in  vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv        = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;
const FRAG_SRC = `#version 300 es
precision highp float;

#define POINT  0
#define SPOT   1
#define AREA   2
#define TORCH  3
#define CANDLE 4
#define CAMPFIRE 5
#define LANTERN 6
#define WINDOW 7
#define NEON   8
#define MAGIC  9
#define FIREFLY 10
#define FLASHLIGHT 11
#define STAGE  12

in  vec2 v_uv;
out vec4 o_color;

uniform vec2      u_res;
uniform vec3      u_ambient;
uniform float     u_opacity;
uniform int       u_nLights;
uniform float     u_bloomAmount;
uniform float     u_bloomRadius;
uniform float     u_bloomThreshold;
uniform float     u_contrast;
uniform float     u_colorTemp;
uniform float     u_time;
uniform float     u_exposure;
uniform float     u_vignette;
uniform float     u_shadowSoft;
uniform int       u_nOcc;
uniform int       u_mode;
uniform int       u_useMask;
uniform int       u_selfLit;
uniform float     u_absorb;
uniform int       u_shadowSteps;
uniform sampler2D u_lightTex;
uniform sampler2D u_occTex;
uniform sampler2D u_maskTex;

vec4 lt_postype(int i) { return texelFetch(u_lightTex, ivec2(0, i), 0); }
vec4 lt_col    (int i) { return texelFetch(u_lightTex, ivec2(1, i), 0); }
vec4 lt_dim    (int i) { return texelFetch(u_lightTex, ivec2(2, i), 0); }
vec4 lt_extra  (int i) { return texelFetch(u_lightTex, ivec2(3, i), 0); }

float smoothstep3(float e0, float e1, float x) {
  float t = clamp((x - e0) / max(e1 - e0, 1e-5), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

// 交错梯度噪声：逐像素伪随机 [0,1)，用于打散采样步长的规则性
float interleavedGradientNoise(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

float pointFalloff(float t) {
  if (t < 0.10) return mix(0.95, 0.80, t / 0.10);
  if (t < 0.25) return mix(0.80, 0.50, (t - 0.10) / 0.15);
  if (t < 0.45) return mix(0.50, 0.25, (t - 0.25) / 0.20);
  if (t < 0.65) return mix(0.25, 0.10, (t - 0.45) / 0.20);
  if (t < 0.85) return mix(0.10, 0.03, (t - 0.65) / 0.20);
               return mix(0.03, 0.00, (t - 0.85) / 0.15);
}

vec3 pointRealistic(vec2 p, int i) {
  vec4 pt = lt_postype(i);
  float d = length(p - pt.xy);
  float R = pt.w;
  if (d >= R) return vec3(0.0);

  vec3  rgb    = lt_col(i).xyz;
  float outer  = pointFalloff(d / R);
  float bT     = clamp(d / (R * u_bloomRadius), 0.0, 1.0);
  float rawA   = (bT < 0.4) ? mix(0.90, 0.40, bT / 0.4) : mix(0.40, 0.00, (bT - 0.4) / 0.6);
  float bloomA = max(rawA - u_bloomThreshold, 0.0) * u_bloomAmount;

  return rgb * outer + mix(rgb, vec3(1.0), 0.25) * bloomA;
}

vec3 spotRealistic(vec2 p, int i) {
  vec4 pt   = lt_postype(i);
  vec4 col  = lt_col(i);
  vec4 dim  = lt_dim(i);
  vec2  toP = p - pt.xy;
  float d   = length(toP);
  float R   = pt.w;
  if (d >= R) return vec3(0.0);

  float arc    = dim.w;
  float soft   = max(col.w, 0.10);
  float delta  = abs(mod(atan(toP.y, toP.x) - dim.z + 3.14159265, 6.28318530) - 3.14159265);
  float softPx = max(soft * d, 1.5);

  if (delta > arc + softPx / max(d, 0.001)) return vec3(0.0);

  float edgePx = d * sin(delta - arc);

  if (edgePx > softPx) return vec3(0.0);

  float angFactor = 1.0 - smoothstep(-softPx * 0.15, softPx, edgePx);
  float axisBoost = 1.0 + 0.18 * clamp(1.0 - delta / max(arc, 0.001), 0.0, 1.0);

  float t = d / R, radial;
  if      (t < 0.08) radial = mix(1.00, 0.92, t / 0.08);
  else if (t < 0.22) radial = mix(0.92, 0.68, (t - 0.08) / 0.14);
  else if (t < 0.45) radial = mix(0.68, 0.38, (t - 0.22) / 0.23);
  else if (t < 0.70) radial = mix(0.38, 0.14, (t - 0.45) / 0.25);
  else if (t < 0.88) radial = mix(0.14, 0.04, (t - 0.70) / 0.18);
  else               radial = mix(0.04, 0.00, (t - 0.88) / 0.12);

  vec3  rgb   = col.xyz;
  float nearT = clamp(d / (R * 0.14), 0.0, 1.0);
  float hazeT = smoothstep3(arc * 0.72, arc, delta);
  float hazeA = hazeT * (1.0 - smoothstep(arc, arc + soft, delta)) * radial * 0.20;

  return rgb * (radial * angFactor * axisBoost)
       + mix(rgb, vec3(1.0), 0.35) * ((1.0 - nearT * nearT) * angFactor * 0.40)
       + rgb * hazeA;
}

float areaFalloff(float t) {
  if (t < 0.25) return mix(0.95, 0.55, t / 0.25);
  if (t < 0.55) return mix(0.55, 0.20, (t - 0.25) / 0.30);
  if (t < 0.80) return mix(0.20, 0.05, (t - 0.55) / 0.25);
               return mix(0.05, 0.00, (t - 0.80) / 0.20);
}

vec3 areaRealistic(vec2 p, int i) {
  vec4 pt   = lt_postype(i);
  vec4 col  = lt_col(i);
  vec4 dim  = lt_dim(i);
  vec2  hd  = abs(p - pt.xy) - vec2(dim.x * 0.5, dim.y * 0.5);
  float sdf = length(max(hd, 0.0)) + min(max(hd.x, hd.y), 0.0);
  float soft = col.w;
  float a    = (sdf <= 0.0) ? 0.95 : (sdf >= soft) ? 0.0 : areaFalloff(sdf / soft);
  vec3  rgb  = col.xyz;
  float bA   = clamp(1.0 - length(p - pt.xy) / max(max(dim.x, dim.y) * 1.8, 1.0), 0.0, 1.0) * 0.12;

  return rgb * a + mix(rgb, vec3(1.0), 0.15) * bA;
}

// ================= 新增灯种 =================

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float flicker3(float t, float seed) {
  return 0.82
       + 0.10 * sin(t * 9.0  + seed * 17.0)
       + 0.05 * sin(t * 21.0 + seed * 5.0)
       + 0.03 * sin(t * 3.3  + seed * 11.0);
}

// 火把：暖色 + 强烈的多频闪烁 + 竖直拉长的火苗
vec3 torchLight(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  float R = max(pt.w, 1.0);
  vec2  q = p - pt.xy;
  float d = length(q);
  if (d >= R) return vec3(0.0);

  float f = flicker3(u_time, float(i) + 1.0);
  float r = d / R;

  vec2 fq = q / R;
  fq.y *= 2.2;
  float flame = exp(-dot(fq, fq) * 5.0);
  float core  = exp(-r * r * 60.0);

  vec3  hot  = mix(col.xyz, vec3(1.0, 0.86, 0.55), 0.45);
  float body = pointFalloff(r) * (0.9 + 0.30 * f);

  return col.xyz * body * f + hot * (flame * 0.50 + core * 0.55) * f;
}

// 烛光：小范围、缓慢呼吸般的轻微跳动
vec3 candleLight(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  float R = max(pt.w, 1.0);
  float d = length(p - pt.xy);
  if (d >= R) return vec3(0.0);

  float seed = float(i) * 2.3 + 4.0;
  float f = 0.93 + 0.05 * sin(u_time * 6.0 + seed) + 0.02 * sin(u_time * 13.0 + seed * 3.0);
  float r = d / R;
  float body = pointFalloff(r) * 0.95 * f;
  float core = exp(-r * r * 90.0);
  vec3  hot  = mix(col.xyz, vec3(1.0, 0.92, 0.75), 0.5);

  return col.xyz * body + hot * core * 0.55 * f;
}

// 篝火：大范围、横向更宽的暖光 + 底部余烬
vec3 campfireLight(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  float R = max(pt.w, 1.0);
  vec2  q = (p - pt.xy) / R;
  q.y *= 1.6;
  float r = length(q);
  if (r >= 1.0) return vec3(0.0);

  float seed = float(i) + 7.0;
  float f = 0.78 + 0.14 * sin(u_time * 7.3 + seed) + 0.08 * sin(u_time * 17.1 + seed * 3.1);
  float body  = pointFalloff(r) * (1.0 + 0.35 * f);
  float ember = pow(max(0.0, 1.0 - r), 3.0) * 0.55;

  return col.xyz * body * f + vec3(1.0, 0.58, 0.22) * ember * f;
}

// 灯笼：稳定的暖光晕 + 一圈柔和亮边，轻微摇晃
vec3 lanternLight(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  float R = max(pt.w, 1.0);
  vec2  q = (p - pt.xy) / R;
  q.y *= 1.12;
  float r = length(q);
  if (r >= 1.0) return vec3(0.0);

  float sway  = 0.97 + 0.03 * sin(u_time * 1.7 + float(i));
  float body  = (1.0 - smoothstep3(0.20, 0.62, r)) * 0.85;
  float inner = exp(-r * r * 5.0) * 0.55;
  float rr    = (r - 0.68) / 0.10;
  float rim   = exp(-rr * rr) * 0.30;

  return col.xyz * (body + inner) * sway + mix(col.xyz, vec3(1.0), 0.55) * rim * sway;
}

// 窗光：柔边矩形 + 十字窗棂
vec3 windowLight(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  vec4 dim = lt_dim(i);

  vec2  q   = p - pt.xy;
  float ang = dim.z;
  float ca  = cos(ang);
  float sa  = sin(ang);
  vec2  r   = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);

  vec2  hw   = vec2(max(dim.x * 0.5, 4.0), max(dim.y * 0.5, 4.0));
  float soft = max(col.w, 6.0);
  vec2  dd   = abs(r) - hw;
  float sdf  = length(max(dd, vec2(0.0))) + min(max(dd.x, dd.y), 0.0);

  float a = 1.0 - smoothstep(-soft, soft, sdf);
  if (a <= 0.001) return vec3(0.0);

  float bar  = 3.0;
  float mx   = smoothstep(-bar, bar, abs(r.x));
  float my   = smoothstep(-bar, bar, abs(r.y));
  float mull = mix(0.30, 1.0, mx * my);
  float inner = 1.0 - smoothstep(0.0, soft * 3.0, -sdf);

  return col.xyz * a * mull * (0.80 + 0.20 * inner);
}

// 霓虹：灯管 + 强泛光 + 电流噪声
vec3 neonLight(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  vec4 dim = lt_dim(i);

  vec2  q      = p - pt.xy;
  float ang    = dim.z;
  vec2  dir    = vec2(cos(ang), sin(ang));
  float along  = dot(q, dir);
  float across = dot(q, vec2(-dir.y, dir.x));

  float halfLen = max(dim.x * 0.5, 1.0);
  float tube    = max(dim.y * 0.5, 1.5);

  float dx   = max(abs(along) - halfLen, 0.0);
  float dist = sqrt(dx * dx + across * across);

  float seed = float(i) * 1.7;
  float buzz = 0.88 + 0.12 * sin(u_time * 47.0 + seed);
  float blip = step(0.93, hash11(floor(u_time * 2.5) + seed));
  buzz *= 1.0 - 0.5 * blip;

  float glow = exp(-dist / (tube * 2.5)) * 0.90 + exp(-dist / (tube * 9.0)) * 0.35;
  float core = exp(-dist / max(tube * 0.8, 0.8)) * 0.90;

  return (col.xyz * glow + mix(col.xyz, vec3(1.0), 0.55) * core) * buzz * 1.3;
}

// 魔法：花瓣状呼吸光晕 + 色相流动 + 星芒
vec3 magicLight(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  float R = max(pt.w, 1.0);
  vec2  q = (p - pt.xy) / R;
  float r = length(q);
  if (r >= 1.0) return vec3(0.0);

  float ang    = atan(q.y, q.x);
  float seed   = float(i) * 1.3;
  float petals = 0.72 + 0.28 * sin(ang * 5.0 + u_time * 1.5 + seed);
  float pulse  = 0.85 + 0.15 * sin(u_time * 2.1 + seed * 2.0);
  float body   = (1.0 - smoothstep3(0.10, 1.0, r / max(petals, 0.35))) * pulse;

  vec3  shifted = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.66) + u_time * 0.12 + dot(col.xyz, vec3(0.33))));
  vec3  c       = mix(col.xyz, shifted, 0.35);
  float sparkle = pow(max(0.0, sin(ang * 11.0 + u_time * 3.5 + seed)), 10.0) * max(0.0, 1.0 - r) * 0.9;

  return c * body + vec3(1.0) * sparkle * pulse;
}

// 萤火：极小的亮点 + 呼吸闪烁
vec3 fireflyLight(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  float R = max(pt.w, 1.0);
  float d = length(p - pt.xy);
  if (d >= R) return vec3(0.0);

  float seed  = float(i) * 2.7;
  float blink = 0.5 + 0.5 * sin(u_time * 1.7 + seed * 6.0);
  blink = 0.15 + 0.85 * blink * blink;

  float r    = d / R;
  float glow = exp(-r * r * 26.0) * 1.30 + exp(-r * r * 5.0) * 0.22;

  return mix(col.xyz, vec3(0.85, 1.0, 0.55), 0.35) * glow * blink;
}

// 聚光灯锥体（手电 / 舞台灯共用），返回 (光锥强度, 距离)
vec2 spotCone(vec2 p, int i) {
  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  vec4 dim = lt_dim(i);

  vec2  toP = p - pt.xy;
  float d   = length(toP);
  if (d >= pt.w) return vec2(0.0, d);

  float arc    = dim.w;
  float soft   = max(col.w, 0.001);
  float delta  = abs(mod(atan(toP.y, toP.x) - dim.z + 3.14159265, 6.28318530) - 3.14159265);
  float softPx = max(soft * d, 1.0);
  float edgePx = d * sin(delta - arc);
  if (edgePx > softPx) return vec2(0.0, d);

  return vec2(1.0 - smoothstep(-softPx * 0.15, softPx, edgePx), d);
}

// 手电：硬边光锥 + 中心热点
vec3 flashlightLight(vec2 p, int i) {
  vec2 cd = spotCone(p, i);
  if (cd.x <= 0.0) return vec3(0.0);

  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  float R = max(pt.w, 1.0);
  float r = clamp(cd.y / R, 0.0, 1.0);

  float fade = 1.0 - smoothstep(0.30, 1.0, r);
  float hr   = r / 0.22;
  float hot  = exp(-hr * hr) * 0.90;

  return col.xyz * cd.x * fade * 1.15 + mix(col.xyz, vec3(1.0), 0.50) * cd.x * hot * 0.80;
}

// 舞台灯：软边光锥 + 光雾
vec3 stageLight(vec2 p, int i) {
  vec2 cd = spotCone(p, i);
  if (cd.x <= 0.0) return vec3(0.0);

  vec4 pt  = lt_postype(i);
  vec4 col = lt_col(i);
  float R = max(pt.w, 1.0);
  float r = clamp(cd.y / R, 0.0, 1.0);

  float body = (1.0 - r * r) * cd.x;
  float haze = cd.x * cd.x * cd.x * 0.35;

  return col.xyz * (body * 1.15 + haze);
}

// 软阴影：光源到像素的线段是否被矩形遮挡体挡住
float shadowVisibility(vec2 p, vec2 lp) {
  if (u_nOcc <= 0) return 1.0;
  vec2 d = p - lp;
  vec2 inv = 1.0 / (d + vec2(1e-4));
  float vis = 1.0;
  for (int k = 0; k < u_nOcc; k++) {
    vec4 r = texelFetch(u_occTex, ivec2(0, k), 0);
    vec2 t1 = (r.xy - lp) * inv;
    vec2 t2 = (r.zw - lp) * inv;
    vec2 tmin = min(t1, t2);
    vec2 tmax = max(t1, t2);
    float tn = max(max(tmin.x, tmin.y), 0.0);
    float tf = min(min(tmax.x, tmax.y), 1.0);
    float hit = tf - tn;
    if (hit > 0.0) {
      vis = min(vis, 1.0 - smoothstep(0.0, max(u_shadowSoft, 1e-4), hit));
    }
  }
  return vis;
}

// 角色轮廓遮挡：沿 光源->像素 的射线采样遮罩纹理
float maskShadow(vec2 p, vec2 lp) {
  if (u_useMask == 0) return 1.0;
  vec2 d = p - lp;
  float dist = length(d);
  if (dist < 2.0) return 1.0;
  float maxT = 1.0 - 2.0 / max(dist, 2.0);
  float absorbed = 0.0;
  bool insideSelf = (u_selfLit == 1);
  int steps = u_shadowSteps;

  // 柔和度：沿垂直方向多采两下，做出半影
  vec2 perp = vec2(-d.y, d.x) / max(dist, 1.0);
  float softPx = u_shadowSoft * dist;
  vec2 off = perp * softPx / u_res;
  
  float jitter = interleavedGradientNoise(p);  

  for (int s = 1; s <= 32; s++) {
    if (s > steps) break;
    float t = ((float(s) + jitter) / float(steps + 1)) * maxT;
    vec2 sp = lp + d * t;
    vec2 uv = sp / u_res;
    float a = texture(u_maskTex, uv).a;
    if (softPx > 0.75) {
      a = max(a, texture(u_maskTex, uv + off).a);
      a = max(a, texture(u_maskTex, uv - off).a);
    }
    if (insideSelf) {
      // 从像素往光源走，先把“自己这块角色”跳过，避免角色自己遮自己
      if (a < 0.08) insideSelf = false;
      continue;
    }
    if (a > 0.95) return 0.0;               // 完全不透光：直接挡住
    absorbed += a;                          // 透光角色：累加"穿过的厚度"
  }

  // 用「射线被遮挡的平均比例」算透射率：
  //   - 厚度越大越暗（连续渐变），薄的地方只是微微一暗
  //   - 结果与采样数无关，调高采样数只影响精度、不会越调越黑
  float frac = absorbed / float(max(steps, 1));
  return clamp(exp(-frac * u_absorb * 8.0), 0.0, 1.0);
}

void main() {
  vec2 pos = vec2(v_uv.x, 1.0 - v_uv.y) * u_res;
  vec3 ambientPart = u_ambient * max(u_opacity, 0.0);
  vec3 lightPart = vec3(0.0);

  for (int i = 0; i < u_nLights; i++) {
    int  lt = int(lt_postype(i).z);
    vec3 lc;
    if      (lt == POINT)      lc = pointRealistic(pos, i);
    else if (lt == SPOT)       lc = spotRealistic(pos, i);
    else if (lt == AREA)       lc = areaRealistic(pos, i);
    else if (lt == TORCH)      lc = torchLight(pos, i);
    else if (lt == CANDLE)     lc = candleLight(pos, i);
    else if (lt == CAMPFIRE)   lc = campfireLight(pos, i);
    else if (lt == LANTERN)    lc = lanternLight(pos, i);
    else if (lt == WINDOW)     lc = windowLight(pos, i);
    else if (lt == NEON)       lc = neonLight(pos, i);
    else if (lt == MAGIC)      lc = magicLight(pos, i);
    else if (lt == FIREFLY)    lc = fireflyLight(pos, i);
    else if (lt == FLASHLIGHT) lc = flashlightLight(pos, i);
    else if (lt == STAGE)      lc = stageLight(pos, i);
    else                       lc = areaRealistic(pos, i);
    float inten = lt_extra(i).x;
    if (inten <= 0.0) inten = 1.0;
    float vis = 1.0;
    if (u_nOcc > 0) vis = shadowVisibility(pos, lt_postype(i).xy);
    if (u_useMask == 1) vis = min(vis, maskShadow(pos, lt_postype(i).xy));
    lightPart += lc * inten * vis;
  }

  float lum = clamp(dot(lightPart, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
  // 覆盖度取最大通道：纯红/纯蓝灯也能照亮画面，只是染成那个颜色
  float cover = clamp(max(lightPart.r, max(lightPart.g, lightPart.b)), 0.0, 1.0);
  vec2 vuv = v_uv - 0.5;
  float vig = clamp(1.0 - u_vignette * dot(vuv, vuv) * 2.0, 0.0, 1.0);
  float expo = max(u_exposure, 0.0);
  float t = u_colorTemp;

  if (u_mode == 0) {
    // 旧模式：一层遮罩
    vec4 acc = vec4(ambientPart + lightPart, clamp(u_opacity, 0.0, 1.0));
    acc.a += lum * (1.0 - clamp(u_opacity, 0.0, 1.0));
    vec3 rgb = clamp(acc.rgb, 0.0, 1.0) * expo * vig;
    rgb = clamp((rgb - 0.5) * u_contrast + 0.5, 0.0, 1.0);
    rgb.r = clamp(rgb.r + t * 0.15, 0.0, 1.0);
    rgb.g = clamp(rgb.g + t * 0.05, 0.0, 1.0);
    rgb.b = clamp(rgb.b - t * 0.18, 0.0, 1.0);
    o_color = vec4(rgb, clamp(acc.a, 0.0, 1.0));
  } else if (u_mode == 1) {
    // 暗层：整张光图（环境光 + 灯光）乘到画面上，所以受光处会带上灯的颜色
    vec3 litmap = clamp(ambientPart + lightPart, 0.0, 1.0);
    litmap = clamp(litmap * expo * vig, 0.0, 1.0);
    o_color = vec4(litmap, 1.0);
  } else {
    // 光层：只负责光晕。颜色拆成"纯色"，亮度交给覆盖度，避免颜色被冲淡
    vec3 tint = clamp(lightPart / max(cover, 0.001), 0.0, 1.0);
    vec3 rgb = tint * expo * vig;
    rgb.r = clamp(rgb.r + t * 0.15, 0.0, 1.0);
    rgb.g = clamp(rgb.g + t * 0.05, 0.0, 1.0);
    rgb.b = clamp(rgb.b - t * 0.18, 0.0, 1.0);
    o_color = vec4(rgb, cover * 0.5);
  }
}`;
const WORKER_SRC = `
'use strict';

const VERT_SRC   = ${JSON.stringify(VERT_SRC)};
const FRAG_SRC   = ${JSON.stringify(FRAG_SRC)};

let gl, prog, vao, u, lightTex, occTex, maskTex, oc;

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function init(w, h) {
  oc = new OffscreenCanvas(w, h);
  gl = oc.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) throw new Error('webgl2 unavailable in worker');

  prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);

  vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const loc = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  lightTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, lightTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  occTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, occTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  maskTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, maskTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  u = {
    res:            gl.getUniformLocation(prog, 'u_res'),
    ambient:        gl.getUniformLocation(prog, 'u_ambient'),
    opacity:        gl.getUniformLocation(prog, 'u_opacity'),
    nLights:        gl.getUniformLocation(prog, 'u_nLights'),
    bloomAmount:    gl.getUniformLocation(prog, 'u_bloomAmount'),
    bloomRadius:    gl.getUniformLocation(prog, 'u_bloomRadius'),
    bloomThreshold: gl.getUniformLocation(prog, 'u_bloomThreshold'),
    contrast:       gl.getUniformLocation(prog, 'u_contrast'),
    colorTemp:      gl.getUniformLocation(prog, 'u_colorTemp'),
    time:           gl.getUniformLocation(prog, 'u_time'),
    exposure:       gl.getUniformLocation(prog, 'u_exposure'),
    vignette:       gl.getUniformLocation(prog, 'u_vignette'),
    shadowSoft:     gl.getUniformLocation(prog, 'u_shadowSoft'),
    nOcc:           gl.getUniformLocation(prog, 'u_nOcc'),
    lightTex:       gl.getUniformLocation(prog, 'u_lightTex'),
    occTex:         gl.getUniformLocation(prog, 'u_occTex'),
    maskTex:        gl.getUniformLocation(prog, 'u_maskTex'),
    mode:           gl.getUniformLocation(prog, 'u_mode'),
    useMask:        gl.getUniformLocation(prog, 'u_useMask'),
    selfLit:        gl.getUniformLocation(prog, 'u_selfLit'),
    absorb:         gl.getUniformLocation(prog, 'u_absorb'),
    shadowSteps:    gl.getUniformLocation(prog, 'u_shadowSteps'),
  };

  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

function render(d) {
  if (oc.width !== d.pw || oc.height !== d.ph) {
    oc.width  = d.pw;
    oc.height = d.ph;

    gl = oc.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });

    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);

    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    lightTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, lightTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  occTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, occTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  maskTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, maskTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    u = {
      res:            gl.getUniformLocation(prog, 'u_res'),
      ambient:        gl.getUniformLocation(prog, 'u_ambient'),
      opacity:        gl.getUniformLocation(prog, 'u_opacity'),
      nLights:        gl.getUniformLocation(prog, 'u_nLights'),
      bloomAmount:    gl.getUniformLocation(prog, 'u_bloomAmount'),
      bloomRadius:    gl.getUniformLocation(prog, 'u_bloomRadius'),
      bloomThreshold: gl.getUniformLocation(prog, 'u_bloomThreshold'),
      contrast:       gl.getUniformLocation(prog, 'u_contrast'),
      colorTemp:      gl.getUniformLocation(prog, 'u_colorTemp'),
      time:           gl.getUniformLocation(prog, 'u_time'),
      exposure:       gl.getUniformLocation(prog, 'u_exposure'),
      vignette:       gl.getUniformLocation(prog, 'u_vignette'),
      shadowSoft:     gl.getUniformLocation(prog, 'u_shadowSoft'),
      nOcc:           gl.getUniformLocation(prog, 'u_nOcc'),
      lightTex:       gl.getUniformLocation(prog, 'u_lightTex'),
      occTex:         gl.getUniformLocation(prog, 'u_occTex'),
      maskTex:        gl.getUniformLocation(prog, 'u_maskTex'),
      mode:           gl.getUniformLocation(prog, 'u_mode'),
      useMask:        gl.getUniformLocation(prog, 'u_useMask'),
      selfLit:        gl.getUniformLocation(prog, 'u_selfLit'),
      absorb:         gl.getUniformLocation(prog, 'u_absorb'),
      shadowSteps:    gl.getUniformLocation(prog, 'u_shadowSteps'),
    };

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  const passes = (d.passes && d.passes.length) ? d.passes : [0];
  const out = [];

  for (let pi = 0; pi < passes.length; pi++) {
    gl.viewport(0, 0, d.pw, d.ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (d.visible) {
      gl.useProgram(prog);
      gl.uniform2f(u.res,              d.w, d.h);
      gl.uniform3f(u.ambient,          d.ambient[0], d.ambient[1], d.ambient[2]);
      gl.uniform1f(u.opacity,          d.opacity);
      gl.uniform1i(u.nLights,          d.n);
      gl.uniform1f(u.bloomAmount,      d.bloomAmount);
      gl.uniform1f(u.bloomRadius,      d.bloomRadius);
      gl.uniform1f(u.bloomThreshold,   d.bloomThreshold);
      gl.uniform1f(u.contrast,         d.contrast   ?? 1.0);
      gl.uniform1f(u.colorTemp,        d.colorTemp  ?? 0.0);
      gl.uniform1f(u.time,             d.time       ?? 0.0);
      gl.uniform1f(u.exposure,         d.exposure   ?? 1.0);
      gl.uniform1f(u.vignette,         d.vignette   ?? 0.0);
      gl.uniform1f(u.shadowSoft,       d.shadowSoft ?? 0.02);
      gl.uniform1i(u.occTex,           1);
      gl.uniform1i(u.maskTex,          2);
      gl.uniform1i(u.nOcc,             d.nOcc       ?? 0);
      gl.uniform1i(u.mode,             passes[pi]);
      gl.uniform1i(u.useMask,          d.useMask ? 1 : 0);
      gl.uniform1i(u.selfLit,          d.selfLit ? 1 : 0);
      gl.uniform1f(u.absorb,           d.absorb ?? 0.8);
      gl.uniform1i(u.shadowSteps,      d.shadowSteps || 12);

      if (d.n > 0) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, lightTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, d.n, 0, gl.RGBA, gl.FLOAT, d.lightBuf);
        gl.uniform1i(u.lightTex, 0);
      }

      if (d.nOcc > 0 && d.occBuf) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, occTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, d.nOcc, 0, gl.RGBA, gl.FLOAT, d.occBuf);
        gl.uniform1i(u.occTex, 1);
      }

      if (d.maskBitmap) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, maskTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d.maskBitmap);
        gl.uniform1i(u.maskTex, 2);
      }

      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    out.push(oc.transferToImageBitmap());
  }

  if (d.maskBitmap && d.maskBitmap.close) { try { d.maskBitmap.close(); } catch (e) {} }
  self.postMessage({ type: 'frame', bitmaps: out }, out);
}

self.onmessage = ({ data: msg }) => {
  if (msg.type === 'init') {
    try {
      init(msg.w, msg.h);
      self.postMessage({ type: 'ready' });
    } catch (e) {
      self.postMessage({ type: 'error', message: e.message });
    }
  } else if (msg.type === 'render') {
    render(msg);
  }
};
`;
function buildGLState(gl) {
const compile = (type, src) => {
const s = gl.createShader(type);
gl.shaderSource(s, src);
gl.compileShader(s);
if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
return s;
};
const prog = gl.createProgram();
gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
const loc = gl.getAttribLocation(prog, 'a_pos');
gl.enableVertexAttribArray(loc);
gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
const lightTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, lightTex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
const uf = name => gl.getUniformLocation(prog, name);
const u = {
res: uf('u_res'),
ambient: uf('u_ambient'),
opacity: uf('u_opacity'),
nLights: uf('u_nLights'),
bloomAmount: uf('u_bloomAmount'),
bloomRadius: uf('u_bloomRadius'),
bloomThreshold: uf('u_bloomThreshold'),
contrast: uf('u_contrast'),
colorTemp: uf('u_colorTemp'),
time: uf('u_time'),
lightTex: uf('u_lightTex'),
occTex: uf('u_occTex'),
maskTex: uf('u_maskTex'),
mode: uf('u_mode'),
useMask: uf('u_useMask'),
selfLit: uf('u_selfLit'),
absorb: uf('u_absorb'),
shadowSteps: uf('u_shadowSteps'),
nOcc: uf('u_nOcc'),
shadowSoft: uf('u_shadowSoft'),
exposure: uf('u_exposure'),
vignette: uf('u_vignette'),
};
const occTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, occTex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
const maskTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, maskTex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
gl.enable(gl.BLEND);
gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
return {
prog,
vao,
u,
lightTex,
occTex,
maskTex
};
}
const isPenguinMod = Scratch.extensions.isPenguinMod === true;
const isTurboWarp = !isPenguinMod;
const RENDER_DEFAULTS = {
shadowOpacity: 0.85,
exposure: 1.0,
vignette: 0.0,
shadowSoft: 0.02,
bgOpacity: 1.0,
ambient: '#333333',
bloomAmount: 1.0,
bloomRadius: 0.32,
bloomThreshold: 0.0,
pixelated: false,
pixelSize: 4,
contrast: 1.0,
colorTemp: 0.0,
resetLightsOnStart: false,
renderThread: 'worker',
cameraFollow: false,
cameraFollowName: 'default',
};
const LIGHT_NUMERIC_PROPS = new Set([
'x', 'y', 'radius', 'width', 'height', 'direction', 'arc', 'softness',
'ltype', 'cr', 'cg', 'cb', 'intensity'
]);
const LIGHT_ALL_PROPS = new Set([
'x', 'y', 'radius', 'width', 'height', 'direction', 'arc', 'softness',
'ltype', 'type', 'color', 'cr', 'cg', 'cb', 'cameraOverride', 'intensity', 'followName'
]);
const STYLES = {
plain: { ambient: '#333333', exposure: 1.00, vignette: 0.00, bloomAmount: 1.0, bloomRadius: 0.32, bloomThreshold: 0.0, contrast: 1.00, colorTemp: 0.00, shadowSoft: 0.02 },
sunny: { ambient: '#8b9bb4', exposure: 1.05, vignette: 0.15, bloomAmount: 1.10, bloomRadius: 0.40, bloomThreshold: 0.05, contrast: 1.05, colorTemp: 0.10, shadowSoft: 0.05 },
dusk: { ambient: '#5a3a2a', exposure: 0.95, vignette: 0.35, bloomAmount: 1.30, bloomRadius: 0.45, bloomThreshold: 0.0, contrast: 1.10, colorTemp: 0.45, shadowSoft: 0.03 },
night: { ambient: '#1a2340', exposure: 0.85, vignette: 0.40, bloomAmount: 1.40, bloomRadius: 0.50, bloomThreshold: 0.0, contrast: 1.15, colorTemp: -0.35, shadowSoft: 0.02 },
cave: { ambient: '#0d0d0f', exposure: 0.80, vignette: 0.60, bloomAmount: 1.20, bloomRadius: 0.40, bloomThreshold: 0.0, contrast: 1.20, colorTemp: 0.00, shadowSoft: 0.01 },
neon: { ambient: '#1a0f2a', exposure: 1.10, vignette: 0.30, bloomAmount: 1.80, bloomRadius: 0.55, bloomThreshold: 0.0, contrast: 1.25, colorTemp: -0.15, shadowSoft: 0.01 },
dungeon: { ambient: '#221a12', exposure: 0.90, vignette: 0.50, bloomAmount: 1.00, bloomRadius: 0.35, bloomThreshold: 0.0, contrast: 1.15, colorTemp: 0.25, shadowSoft: 0.02 },
cinematic: { ambient: '#20242c', exposure: 1.00, vignette: 0.45, bloomAmount: 1.20, bloomRadius: 0.42, bloomThreshold: 0.0, contrast: 1.20, colorTemp: 0.05, shadowSoft: 0.02 }
};
let occCounter = 0;
const ANIMATED_LTYPES = { 3: 1, 4: 1, 5: 1, 8: 1, 9: 1, 10: 1 };
const LIGHT_KINDS = {
point: {
text: '点光 / point', ltype: 0, shape: 'point',
radius: 150, color: '#ffffff', softness: 0, width: 0, height: 0, direction: 0, arc: 360
},
spot: {
text: '聚光 / spot', ltype: 1, shape: 'spot',
radius: 200, color: '#ffffff', softness: 0.174, width: 0, height: 0, direction: 180, arc: 40
},
area: {
text: '面光 / area', ltype: 2, shape: 'area',
radius: 0, color: '#ffffff', softness: 40, width: 100, height: 60, direction: 0, arc: 360
},
torch: {
text: '火把 / torch', ltype: 3, shape: 'point',
radius: 190, color: '#ff9a3c', softness: 0, width: 0, height: 0, direction: 0, arc: 360
},
candle: {
text: '烛光 / candle', ltype: 4, shape: 'point',
radius: 95, color: '#ffb066', softness: 0, width: 0, height: 0, direction: 0, arc: 360
},
campfire: {
text: '篝火 / campfire', ltype: 5, shape: 'point',
radius: 270, color: '#ff7a1c', softness: 0, width: 0, height: 0, direction: 0, arc: 360
},
lantern: {
text: '灯笼 / lantern', ltype: 6, shape: 'point',
radius: 160, color: '#ffd08a', softness: 0, width: 0, height: 0, direction: 0, arc: 360
},
window: {
text: '窗光 / window', ltype: 7, shape: 'area',
radius: 0, color: '#cfe6ff', softness: 18, width: 170, height: 130, direction: 90, arc: 360
},
neon: {
text: '霓虹 / neon', ltype: 8, shape: 'area',
radius: 0, color: '#ff3df0', softness: 0, width: 220, height: 9, direction: 90, arc: 360
},
magic: {
text: '魔法 / magic', ltype: 9, shape: 'point',
radius: 180, color: '#b06bff', softness: 0, width: 0, height: 0, direction: 0, arc: 360
},
firefly: {
text: '萤火 / firefly', ltype: 10, shape: 'point',
radius: 70, color: '#b8ff66', softness: 0, width: 0, height: 0, direction: 0, arc: 360
},
flashlight: {
text: '手电 / flashlight', ltype: 11, shape: 'spot',
radius: 340, color: '#fff4d6', softness: 0.10, width: 0, height: 0, direction: 180, arc: 18
},
stage: {
text: '舞台灯 / stage', ltype: 12, shape: 'spot',
radius: 430, color: '#ffffff', softness: 0.24, width: 0, height: 0, direction: 180, arc: 24
}
};
function toHexColor(value) {
if (value === null || value === undefined) return '';
if (Array.isArray(value)) {
if (value.length < 3) return '';
let out = '#';
for (let i = 0; i < 3; i++) {
let n = Math.round(Number(value[i]));
if (!isFinite(n)) n = 0;
n = Math.max(0, Math.min(255, n));
out += (n < 16 ? '0' : '') + n.toString(16);
}
return out;
}
const s = String(value).trim();
if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
if (/^[0-9a-fA-F]{6}$/.test(s)) return '#' + s;
if (/^#[0-9a-fA-F]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
if (/^[0-9a-fA-F]{3}$/.test(s)) return '#' + s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
return '';
}
class LightExtension {
constructor() {
this.lights = {};
this.ambient = RENDER_DEFAULTS.ambient;
this.visible = true;
this.shadowOpacity = RENDER_DEFAULTS.shadowOpacity;
this.bgOpacity = RENDER_DEFAULTS.bgOpacity;
this.bloomAmount = RENDER_DEFAULTS.bloomAmount;
this.bloomRadius = RENDER_DEFAULTS.bloomRadius;
this.bloomThreshold = RENDER_DEFAULTS.bloomThreshold;
this.pixelated = RENDER_DEFAULTS.pixelated;
this.pixelSize = RENDER_DEFAULTS.pixelSize;
this.contrast = RENDER_DEFAULTS.contrast;
this.colorTemp = RENDER_DEFAULTS.colorTemp;
this.resetLightsOnStart = RENDER_DEFAULTS.resetLightsOnStart;
this.renderThread = RENDER_DEFAULTS.renderThread;
this.cameraFollow = RENDER_DEFAULTS.cameraFollow;
this.cameraFollowName = RENDER_DEFAULTS.cameraFollowName;
this.inclusionMode = 'Blacklist';
this._inclusionList = [];
this.exposure = RENDER_DEFAULTS.exposure;
this.vignette = RENDER_DEFAULTS.vignette;
this.shadowSoft = RENDER_DEFAULTS.shadowSoft;
this.shadows = true;
this.autoOccluders = false;
this.occluders = {};
this._occData = null;
this._mode = 'none';
this._worker = null;
this._workerReady = false;
this._pendingRender = null;
this._workerBusy = false;
this._nextRender = null;
this._displayCtx = null;
this._gl = null;
this._glState = null;
this._dirty = true;
this._excludedNames = new Set();
this._excludedTargetIds = new Set();
this._includedTargetIds = new Set();
this._costumeImageCache = new Map();
this._lastGLBitmap = null;
this._lastBitmapPw = 0;
this._lastBitmapPh = 0;
this._cachedPw = 0;
this._cachedPh = 0;
this._cachedNativeDpr = 0;
this._uboData = null;
this._ambientRGB = this.hexToRgb(this.ambient);
this.canvas = document.createElement('canvas');
this.canvas.style.cssText =
'position:absolute;pointer-events:none;z-index:0;mix-blend-mode:multiply;display:block;clip-path:inset(0 round inherit);';
this.lightCanvas = document.createElement('canvas');
this.lightCanvas.style.cssText =
'position:absolute;pointer-events:none;z-index:1;mix-blend-mode:screen;display:none;clip-path:inset(0 round inherit);';
this._lightCtx = this.lightCanvas.getContext('2d');
this.layerMode = 'light';
this.spriteShadows = true;
this.selfLit = true;
this.spriteAbsorb = 1.0;
this.absorbDensity = 0.8;
this.absorbBySprite = {};
this.shadowSteps = 24;
this._bitmaps = {};
this._maskBitmap = null;
this._maskCanvas = null;
this._maskTmp = null;
this._imgCache = new Map();
this._imgLoading = new Set();
this._loadingOverlay = null;
this._createLoadingOverlay(3);
this._init();
this.attachToStage();
this._boundRender = this._render.bind(this);
this._boundSyncPos = () => {
if (!this.canvas.isConnected) {
this._tryAttach();
}
this._syncCanvasPosition();
this._markDirty();
this._render();
};
this._setupResizeObserver();
window.addEventListener('resize', this._boundSyncPos);
document.addEventListener('fullscreenchange', this._boundSyncPos);
Scratch.vm.runtime.on('AFTER_EXECUTE', () => this._syncLightBindings());
Scratch.vm.runtime.on('AFTER_EXECUTE', this._boundRender);
Scratch.vm.runtime.on('PROJECT_START', () => {
if (this.resetLightsOnStart) this.clearLights();
});
Scratch.vm.runtime.on('PROJECT_STOP_ALL', () => {
const liveIds = new Set(Scratch.vm.runtime.targets.map(t => t.id));
for (const id of this._excludedTargetIds) {
if (!liveIds.has(id)) this._excludedTargetIds.delete(id);
}
for (const id of this._includedTargetIds) {
if (!liveIds.has(id)) this._includedTargetIds.delete(id);
}
this._markDirty();
});
this.lightBindings = new Map();
this._styleTransition = null;
this._loadRenderSettings();
}
async openRenderSettings() {
const ScratchBlocks = window.ScratchBlocks;
if (!ScratchBlocks || !ScratchBlocks.customPrompt) {
const op = parseFloat(prompt('遮罩不透明度 / Overlay Opacity (0-1):', this.shadowOpacity));
if (!isNaN(op)) this.shadowOpacity = Math.max(0, Math.min(1, op));
const amb = prompt('环境光颜色 / Ambient color (hex):', this.ambient);
if (amb) {
this.ambient = amb;
this._ambientRGB = this.hexToRgb(amb);
}
this._saveRenderSettings();
this._markDirty();
return;
}
const snapshot = {
shadowOpacity: this.shadowOpacity,
bgOpacity: this.bgOpacity,
ambient: this.ambient,
bloomAmount: this.bloomAmount,
bloomRadius: this.bloomRadius,
bloomThreshold: this.bloomThreshold,
pixelated: this.pixelated,
pixelSize: this.pixelSize,
contrast: this.contrast,
colorTemp: this.colorTemp,
resetLightsOnStart: this.resetLightsOnStart,
renderThread: this.renderThread,
cameraFollow: this.cameraFollow,
cameraFollowName: this.cameraFollowName,
inclusionMode: this.inclusionMode,
inclusionList: [...this._inclusionList],
};
let pending = {
...snapshot,
inclusionList: [...snapshot.inclusionList]
};
const applyPending = () => {
this.shadowOpacity = pending.shadowOpacity;
this.bgOpacity = pending.bgOpacity;
this.ambient = pending.ambient;
this._ambientRGB = this.hexToRgb(pending.ambient);
this.bloomAmount = pending.bloomAmount;
this.bloomRadius = pending.bloomRadius;
this.bloomThreshold = pending.bloomThreshold;
this.pixelated = pending.pixelated;
this.pixelSize = pending.pixelSize;
this.contrast = pending.contrast;
this.colorTemp = pending.colorTemp;
this.resetLightsOnStart = pending.resetLightsOnStart;
this.cameraFollow = pending.cameraFollow;
this.cameraFollowName = pending.cameraFollowName;
this.inclusionMode = pending.inclusionMode;
this._inclusionList = [...(pending.inclusionList || [])];
this._markDirty();
};
const modal = await ScratchBlocks.customPrompt({
title: '渲染设置 / Render Settings'
}, {
content: {
width: '500px'
}
},
[{
name: '保存 / Save',
role: 'ok',
callback: () => {
applyPending();
this._saveRenderSettings();
}
},
{
name: '取消 / Cancel',
role: 'cancel',
callback: () => {
this.shadowOpacity = snapshot.shadowOpacity;
this.bgOpacity = snapshot.bgOpacity;
this.ambient = snapshot.ambient;
this._ambientRGB = this.hexToRgb(snapshot.ambient);
this.bloomAmount = snapshot.bloomAmount;
this.bloomRadius = snapshot.bloomRadius;
this.bloomThreshold = snapshot.bloomThreshold;
this.pixelated = snapshot.pixelated;
this.pixelSize = snapshot.pixelSize;
this.contrast = snapshot.contrast;
this.colorTemp = snapshot.colorTemp;
this.resetLightsOnStart = snapshot.resetLightsOnStart;
this.cameraFollow = snapshot.cameraFollow;
this.cameraFollowName = snapshot.cameraFollowName;
if (this.renderThread !== snapshot.renderThread) {
this.renderThread = snapshot.renderThread;
this._switchRenderThread(this.renderThread);
}
this.inclusionMode = snapshot.inclusionMode;
this._inclusionList = [...snapshot.inclusionList];
this._markDirty();
}
}
]
);
const container = document.createElement('div');
container.style.cssText = 'display:flex;flex-direction:column;gap:12px;padding:12px 16px 20px;margin:8px;font-family:sans-serif;max-height:420px;overflow-y:auto;';
const headerNote = document.createElement('div');
headerNote.textContent = '所有设置都会保存到你的作品中！ / All settings are saved to your project!';
headerNote.style.cssText = 'font-size:0.85rem;font-weight:600;color:#4a9eff;padding:6px 10px;background:rgba(74,158,255,0.1);border-radius:6px;border:1px solid rgba(74,158,255,0.3);';
container.appendChild(headerNote);
const makeRow = (labelText, inputEl, valueEl) => {
const row = document.createElement('div');
row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:4px 8px;';
const lbl = document.createElement('label');
lbl.textContent = labelText;
lbl.style.cssText = 'min-width:130px;font-size:0.88rem;font-weight:600;';
row.appendChild(lbl);
row.appendChild(inputEl);
if (valueEl) row.appendChild(valueEl);
return row;
};
const makeSlider = (min, max, step, initVal, onChange) => {
const sl = document.createElement('input');
sl.type = 'range';
sl.min = min;
sl.max = max;
sl.step = step;
sl.value = initVal;
sl.style.cssText = 'flex:1;cursor:pointer;';
const val = document.createElement('span');
val.style.cssText = 'width:36px;font-size:0.82rem;text-align:right;opacity:0.7;flex-shrink:0;';
sl.addEventListener('input', () => {
val.textContent = onChange(sl.value);
applyPending();
});
return [sl, val];
};
const [shadowSlider, shadowVal] = makeSlider(0, 100, 1, Math.round(this.shadowOpacity * 100), v => {
pending.shadowOpacity = v / 100;
return (v / 100).toFixed(2);
});
shadowVal.textContent = this.shadowOpacity.toFixed(2);
container.appendChild(makeRow('遮罩不透明度 / Overlay Opacity', shadowSlider, shadowVal));
const [bgOpacitySlider, bgOpacityVal] = makeSlider(0, 100, 1, Math.round(this.bgOpacity * 100), v => {
pending.bgOpacity = v / 100;
return (v / 100).toFixed(2);
});
bgOpacityVal.textContent = this.bgOpacity.toFixed(2);
container.appendChild(makeRow('背景不透明度 / Background Opacity', bgOpacitySlider, bgOpacityVal));
const ambientInput = document.createElement('input');
ambientInput.type = 'color';
ambientInput.value = this.ambient;
ambientInput.style.cssText = 'width:32px;height:32px;border:none;padding:0;cursor:pointer;border-radius:4px;';
ambientInput.addEventListener('input', () => {
pending.ambient = ambientInput.value;
applyPending();
});
container.appendChild(makeRow('环境光颜色 / Ambient Color', ambientInput));
const [bloomSlider, bloomVal] = makeSlider(0, 200, 1, Math.round(this.bloomAmount * 100), v => {
pending.bloomAmount = v / 100;
return (v / 100).toFixed(2);
});
bloomVal.textContent = this.bloomAmount.toFixed(2);
container.appendChild(makeRow('泛光强度 / Bloom Amount', bloomSlider, bloomVal));
const [bloomRadiusSlider, bloomRadiusVal] = makeSlider(1, 100, 1, Math.round(this.bloomRadius * 100), v => {
pending.bloomRadius = v / 100;
return (v / 100).toFixed(2);
});
bloomRadiusVal.textContent = this.bloomRadius.toFixed(2);
container.appendChild(makeRow('泛光半径 / Bloom Radius', bloomRadiusSlider, bloomRadiusVal));
const [bloomThreshSlider, bloomThreshVal] = makeSlider(0, 100, 1, Math.round(this.bloomThreshold * 100), v => {
pending.bloomThreshold = v / 100;
return (v / 100).toFixed(2);
});
bloomThreshVal.textContent = this.bloomThreshold.toFixed(2);
container.appendChild(makeRow('泛光阈值 / Bloom Threshold', bloomThreshSlider, bloomThreshVal));
const pixelSection = document.createElement('div');
pixelSection.style.cssText = 'display:flex;flex-direction:column;gap:6px;padding:12px 16px 14px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);border-radius:8px;';
const pixelHeaderRow = document.createElement('div');
pixelHeaderRow.style.cssText = 'display:flex;align-items:center;gap:12px;padding:2px 8px;';
const pixelLabel = document.createElement('label');
pixelLabel.textContent = '像素化渲染 / Pixelated Rendering';
pixelLabel.style.cssText = 'min-width:140px;font-size:0.88rem;font-weight:600;';
const pixelToggle = document.createElement('input');
pixelToggle.type = 'checkbox';
pixelToggle.checked = this.pixelated;
pixelToggle.style.cssText = 'width:17px;height:17px;cursor:pointer;accent-color:#4a9eff;';
pixelHeaderRow.appendChild(pixelLabel);
pixelHeaderRow.appendChild(pixelToggle);
pixelSection.appendChild(pixelHeaderRow);
const pixelSizeRow = document.createElement('div');
pixelSizeRow.style.cssText = `display:flex;align-items:center;gap:12px;padding:4px 8px;min-width:0;opacity:${this.pixelated ? 1 : 0.35};transition:opacity 0.2s;pointer-events:${this.pixelated ? 'auto' : 'none'};`;
const pixelSizeLabel = document.createElement('label');
pixelSizeLabel.textContent = `\u21B3 像素大小 Pixel Size (${this.pixelSize}px)`;
pixelSizeLabel.style.cssText = 'min-width:130px;font-size:0.85rem;font-weight:500;opacity:0.85;white-space:nowrap;';
const [pixelSizeSlider] = makeSlider(1, 16, 1, this.pixelSize, v => {
pending.pixelSize = parseInt(v, 10);
pixelSizeLabel.textContent = `\u21B3 像素大小 Pixel Size (${v}px)`;
return v + 'px';
});
pixelSizeRow.appendChild(pixelSizeLabel);
pixelSizeRow.appendChild(pixelSizeSlider);
pixelSection.appendChild(pixelSizeRow);
pixelToggle.addEventListener('change', () => {
pending.pixelated = pixelToggle.checked;
pixelSizeRow.style.opacity = pixelToggle.checked ? '1' : '0.35';
pixelSizeRow.style.pointerEvents = pixelToggle.checked ? 'auto' : 'none';
applyPending();
});
container.appendChild(pixelSection);
const [contrastSlider, contrastVal] = makeSlider(50, 200, 1, Math.round(this.contrast * 100), v => {
pending.contrast = v / 100;
return (v / 100).toFixed(2);
});
contrastVal.textContent = this.contrast.toFixed(2);
container.appendChild(makeRow('对比度 / Contrast', contrastSlider, contrastVal));
const [colorTempSlider, colorTempVal] = makeSlider(-100, 100, 1, Math.round(this.colorTemp * 100), v => {
pending.colorTemp = v / 100;
const label = v > 0 ? `+${(v/100).toFixed(2)} 暖 warm` : v < 0 ? `${(v/100).toFixed(2)} 冷 cool` : '0 中性 neutral';
return label;
});
colorTempVal.textContent = this.colorTemp === 0 ? '0 中性 neutral' : (this.colorTemp > 0 ? `+${this.colorTemp.toFixed(2)} 暖 warm` : `${this.colorTemp.toFixed(2)} 冷 cool`);
colorTempVal.style.minWidth = '90px';
container.appendChild(makeRow('色温 / Color Temperature', colorTempSlider, colorTempVal));
const resetOnStartToggle = document.createElement('input');
resetOnStartToggle.type = 'checkbox';
resetOnStartToggle.checked = this.resetLightsOnStart;
resetOnStartToggle.style.cssText = 'width:17px;height:17px;cursor:pointer;accent-color:#4a9eff;';
resetOnStartToggle.addEventListener('change', () => {
pending.resetLightsOnStart = resetOnStartToggle.checked;
applyPending();
});
container.appendChild(makeRow('开始时重置光源 / Reset Lights on Start', resetOnStartToggle));
if (isPenguinMod) {
const cameraFollowToggle = document.createElement('input');
cameraFollowToggle.type = 'checkbox';
cameraFollowToggle.checked = this.cameraFollow;
cameraFollowToggle.style.cssText = 'width:17px;height:17px;cursor:pointer;accent-color:#4a9eff;';
cameraFollowToggle.addEventListener('change', () => {
pending.cameraFollow = cameraFollowToggle.checked;
applyPending();
});
container.appendChild(makeRow('跟随 PM 摄像机 / Follow PM Camera', cameraFollowToggle));
}
const renderThreadSelect = document.createElement('select');
renderThreadSelect.style.cssText = 'flex:1;padding:4px 8px;border-radius:4px;font-size:0.85rem;cursor:pointer;';
['worker', 'main'].forEach(opt => {
const o = document.createElement('option');
o.value = opt;
o.textContent = opt === 'worker' ? 'Worker 线程 / Worker Thread' : '主线程 / Main Thread';
if (this.renderThread === opt) o.selected = true;
renderThreadSelect.appendChild(o);
});
renderThreadSelect.addEventListener('change', () => {
pending.renderThread = renderThreadSelect.value;
this.renderThread = renderThreadSelect.value;
this._switchRenderThread(renderThreadSelect.value);
this._saveRenderSettings();
});
container.appendChild(makeRow('渲染线程 / Render Thread', renderThreadSelect));
const inclusionSection = document.createElement('div');
inclusionSection.style.cssText = 'display:flex;flex-direction:column;gap:10px;padding:10px 16px 14px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);border-radius:8px;';
const inclusionHeaderRow = document.createElement('div');
inclusionHeaderRow.style.cssText = 'display:flex;align-items:center;gap:12px;padding:2px 8px;';
const inclusionLabel = document.createElement('label');
inclusionLabel.textContent = '包含模式 / Inclusion Mode';
inclusionLabel.style.cssText = 'min-width:130px;font-size:0.88rem;font-weight:600;';
const inclusionSelect = document.createElement('select');
inclusionSelect.style.cssText = 'flex:1;padding:4px 8px;border-radius:4px;font-size:0.85rem;cursor:pointer;';
[['Blacklist', '黑名单 / Blacklist'], ['Whitelist', '白名单 / Whitelist']].forEach(([val, txt]) => {
const o = document.createElement('option');
o.value = val;
o.textContent = txt;
if (this.inclusionMode === val) o.selected = true;
inclusionSelect.appendChild(o);
});
inclusionHeaderRow.appendChild(inclusionLabel);
inclusionHeaderRow.appendChild(inclusionSelect);
inclusionSection.appendChild(inclusionHeaderRow);
const inclusionDesc = document.createElement('div');
inclusionDesc.style.cssText = 'font-size:0.78rem;opacity:0.6;padding:0 8px;';
const updateInclusionDesc = () => {
inclusionDesc.textContent = inclusionSelect.value === 'Blacklist' ?
'选中的角色会被排除在光照之外。 / Selected sprites will be excluded from lighting.' :
'只有选中的角色会受到光照。 / Only selected sprites will receive lighting.';
};
updateInclusionDesc();
inclusionSection.appendChild(inclusionDesc);
const spriteListContainer = document.createElement('div');
spriteListContainer.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:150px;overflow-y:auto;padding:4px 8px;';
const allSprites = [...new Set(Scratch.vm.runtime.targets.filter(t => !t.isStage && t.isOriginal).map(t => t.sprite.name))];
const rebuildSpriteList = () => {
spriteListContainer.innerHTML = '';
if (allSprites.length === 0) {
const empty = document.createElement('div');
empty.textContent = '没有找到角色。 / No sprites found.';
empty.style.cssText = 'font-size:0.8rem;opacity:0.5;';
spriteListContainer.appendChild(empty);
return;
}
allSprites.forEach(name => {
const row = document.createElement('label');
row.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:0.85rem;cursor:pointer;';
const cb = document.createElement('input');
cb.type = 'checkbox';
cb.style.cssText = 'width:15px;height:15px;accent-color:#4a9eff;cursor:pointer;';
cb.checked = pending.inclusionList.includes(name);
cb.addEventListener('change', () => {
if (cb.checked) {
if (!pending.inclusionList.includes(name)) pending.inclusionList.push(name);
} else {
pending.inclusionList = pending.inclusionList.filter(n => n !== name);
}
applyPending();
});
const nameSpan = document.createElement('span');
nameSpan.textContent = name;
row.appendChild(cb);
row.appendChild(nameSpan);
spriteListContainer.appendChild(row);
});
};
inclusionSection.appendChild(spriteListContainer);
container.appendChild(inclusionSection);
pending.inclusionMode = this.inclusionMode;
pending.inclusionList = [...this._inclusionList];
rebuildSpriteList();
inclusionSelect.addEventListener('change', () => {
pending.inclusionMode = inclusionSelect.value;
updateInclusionDesc();
applyPending();
});
const resetBtn = document.createElement('button');
resetBtn.textContent = '恢复默认值 / Reset to Defaults';
resetBtn.style.cssText = 'align-self:flex-start;margin-top:4px;padding:7px 18px;font-size:0.82rem;cursor:pointer;border-radius:4px;';
resetBtn.addEventListener('click', () => {
pending = {
...RENDER_DEFAULTS,
inclusionMode: 'Blacklist',
inclusionList: []
};
shadowSlider.value = Math.round(RENDER_DEFAULTS.shadowOpacity * 100);
shadowVal.textContent = RENDER_DEFAULTS.shadowOpacity.toFixed(2);
bgOpacitySlider.value = Math.round(RENDER_DEFAULTS.bgOpacity * 100);
bgOpacityVal.textContent = RENDER_DEFAULTS.bgOpacity.toFixed(2);
ambientInput.value = RENDER_DEFAULTS.ambient;
bloomSlider.value = Math.round(RENDER_DEFAULTS.bloomAmount * 100);
bloomVal.textContent = RENDER_DEFAULTS.bloomAmount.toFixed(2);
bloomRadiusSlider.value = Math.round(RENDER_DEFAULTS.bloomRadius * 100);
bloomRadiusVal.textContent = RENDER_DEFAULTS.bloomRadius.toFixed(2);
bloomThreshSlider.value = Math.round(RENDER_DEFAULTS.bloomThreshold * 100);
bloomThreshVal.textContent = RENDER_DEFAULTS.bloomThreshold.toFixed(2);
pixelToggle.checked = RENDER_DEFAULTS.pixelated;
pixelSizeSlider.value = RENDER_DEFAULTS.pixelSize;
pixelSizeLabel.textContent = `\u21B3 像素大小 Pixel Size (${RENDER_DEFAULTS.pixelSize}px)`;
pixelSizeRow.style.opacity = RENDER_DEFAULTS.pixelated ? '1' : '0.35';
pixelSizeRow.style.pointerEvents = RENDER_DEFAULTS.pixelated ? 'auto' : 'none';
contrastSlider.value = Math.round(RENDER_DEFAULTS.contrast * 100);
contrastVal.textContent = RENDER_DEFAULTS.contrast.toFixed(2);
colorTempSlider.value = Math.round(RENDER_DEFAULTS.colorTemp * 100);
colorTempVal.textContent = '0 中性 neutral';
resetOnStartToggle.checked = RENDER_DEFAULTS.resetLightsOnStart;
renderThreadSelect.value = RENDER_DEFAULTS.renderThread;
if (this.renderThread !== RENDER_DEFAULTS.renderThread) {
this.renderThread = RENDER_DEFAULTS.renderThread;
this._switchRenderThread(this.renderThread);
this._saveRenderSettings();
}
inclusionSelect.value = 'Blacklist';
updateInclusionDesc();
rebuildSpriteList();
applyPending();
});
container.appendChild(resetBtn);
const footerNote = document.createElement('div');
footerNote.textContent = '扩展作者 / Created by gen1x_loll (Gen1x/G1nX) · 有 bug 请在 Discord 找他 / DM me on Discord if it bugs!';
footerNote.style.cssText = 'font-size:0.72rem;opacity:0.5;text-align:center;margin-top:4px;';
container.appendChild(footerNote);
modal.appendChild(container);
}
_saveRenderSettings() {
if (isPenguinMod) return;
try {
const vm = Scratch.vm;
if (!vm.runtime.extensionStorage) vm.runtime.extensionStorage = {};
if (!vm.runtime.extensionStorage.simpleLighting) vm.runtime.extensionStorage.simpleLighting = {};
Object.assign(vm.runtime.extensionStorage.simpleLighting, {
shadowOpacity: this.shadowOpacity,
bgOpacity: this.bgOpacity,
ambient: this.ambient,
bloomAmount: this.bloomAmount,
bloomRadius: this.bloomRadius,
bloomThreshold: this.bloomThreshold,
pixelated: this.pixelated,
pixelSize: this.pixelSize,
contrast: this.contrast,
colorTemp: this.colorTemp,
resetLightsOnStart: this.resetLightsOnStart,
renderThread: this.renderThread,
exposure: this.exposure,
vignette: this.vignette,
shadowSoft: this.shadowSoft,
});
} catch (e) {}
}
_loadRenderSettings() {
if (isPenguinMod) return;
try {
const vm = Scratch.vm;
const s = vm.runtime.extensionStorage?.simpleLighting;
if (!s) return;
if (typeof s.shadowOpacity === 'number') this.shadowOpacity = s.shadowOpacity;
if (typeof s.bgOpacity === 'number') this.bgOpacity = s.bgOpacity;
if (typeof s.ambient === 'string') {
this.ambient = s.ambient;
this._ambientRGB = this.hexToRgb(s.ambient);
}
if (typeof s.bloomAmount === 'number') this.bloomAmount = s.bloomAmount;
if (typeof s.bloomRadius === 'number') this.bloomRadius = s.bloomRadius;
if (typeof s.bloomThreshold === 'number') this.bloomThreshold = s.bloomThreshold;
if (typeof s.pixelated === 'boolean') this.pixelated = s.pixelated;
if (typeof s.pixelSize === 'number') this.pixelSize = s.pixelSize;
if (typeof s.contrast === 'number') this.contrast = s.contrast;
if (typeof s.colorTemp === 'number') this.colorTemp = s.colorTemp;
if (typeof s.resetLightsOnStart === 'boolean') this.resetLightsOnStart = s.resetLightsOnStart;
if (typeof s.exposure === 'number') this.exposure = s.exposure;
if (typeof s.vignette === 'number') this.vignette = s.vignette;
if (typeof s.shadowSoft === 'number') this.shadowSoft = s.shadowSoft;
if (typeof s.renderThread === 'string' && (s.renderThread === 'worker' || s.renderThread === 'main')) {
this.renderThread = s.renderThread;
this._switchRenderThread(this.renderThread);
}
} catch (e) {}
}
serialize() {
if (isPenguinMod) {
return {
shadowOpacity: this.shadowOpacity,
bgOpacity: this.bgOpacity,
ambient: this.ambient,
bloomAmount: this.bloomAmount,
bloomRadius: this.bloomRadius,
bloomThreshold: this.bloomThreshold,
pixelated: this.pixelated,
pixelSize: this.pixelSize,
contrast: this.contrast,
colorTemp: this.colorTemp,
resetLightsOnStart: this.resetLightsOnStart,
renderThread: this.renderThread,
cameraFollow: this.cameraFollow,
cameraFollowName: this.cameraFollowName,
inclusionMode: this.inclusionMode,
inclusionList: [...this._inclusionList],
};
}
return {};
}
deserialize(data) {
if (isPenguinMod && data) {
if (typeof data.shadowOpacity === 'number') this.shadowOpacity = data.shadowOpacity;
if (typeof data.bgOpacity === 'number') this.bgOpacity = data.bgOpacity;
if (typeof data.ambient === 'string') {
this.ambient = data.ambient;
this._ambientRGB = this.hexToRgb(data.ambient);
}
if (typeof data.bloomAmount === 'number') this.bloomAmount = data.bloomAmount;
if (typeof data.bloomRadius === 'number') this.bloomRadius = data.bloomRadius;
if (typeof data.bloomThreshold === 'number') this.bloomThreshold = data.bloomThreshold;
if (typeof data.pixelated === 'boolean') this.pixelated = data.pixelated;
if (typeof data.pixelSize === 'number') this.pixelSize = data.pixelSize;
if (typeof data.contrast === 'number') this.contrast = data.contrast;
if (typeof data.colorTemp === 'number') this.colorTemp = data.colorTemp;
if (typeof data.resetLightsOnStart === 'boolean') this.resetLightsOnStart = data.resetLightsOnStart;
if (typeof data.renderThread === 'string' && (data.renderThread === 'worker' || data.renderThread === 'main')) {
this.renderThread = data.renderThread;
this._switchRenderThread(this.renderThread);
}
if (typeof data.cameraFollow === 'boolean') this.cameraFollow = data.cameraFollow;
if (typeof data.cameraFollowName === 'string') this.cameraFollowName = data.cameraFollowName;
if (typeof data.inclusionMode === 'string') this.inclusionMode = data.inclusionMode;
if (Array.isArray(data.inclusionList)) this._inclusionList = data.inclusionList;
this._markDirty();
}
}
_createLoadingOverlay(totalSteps) {
if (typeof scaffolding !== "undefined") return;
const overlay = document.createElement('div');
overlay.style.cssText =
'position:absolute;pointer-events:none;z-index:1;display:flex;flex-direction:column;' +
'align-items:center;justify-content:center;gap:10px;' +
'background:rgba(0,0,0,0.55);clip-path:inset(0 round inherit);' +
'font-family:sans-serif;box-sizing:border-box;';
const label = document.createElement('div');
label.textContent = '正在加载光照引擎… / Loading the Lighting engine\u2026';
label.style.cssText =
'color:#fff;font-size:13px;font-weight:600;letter-spacing:0.03em;' +
'text-shadow:0 1px 4px rgba(0,0,0,0.8);white-space:nowrap;' +
'text-align:center;width:100%;';
const trackEl = document.createElement('div');
trackEl.style.cssText =
'width:60%;max-width:200px;min-width:80px;height:5px;' +
'background:rgba(255,255,255,0.2);border-radius:3px;overflow:hidden;flex-shrink:0;';
const fillEl = document.createElement('div');
fillEl.style.cssText =
'height:100%;width:0%;background:#4a9eff;' +
'transition:width 0.35s cubic-bezier(0.4,0,0.2,1);';
const statusEl = document.createElement('div');
statusEl.style.cssText =
'color:rgba(255,255,255,0.55);font-size:10px;letter-spacing:0.02em;' +
'white-space:nowrap;text-align:center;width:100%;transition:opacity 0.2s ease;';
trackEl.appendChild(fillEl);
overlay.appendChild(label);
overlay.appendChild(trackEl);
overlay.appendChild(statusEl);
this._loadingOverlay = overlay;
this._loadingFill = fillEl;
this._loadingStatus = statusEl;
this._loadingSteps = 0;
this._loadingTotalSteps = totalSteps;
this._syncLoadingOverlay = () => {
if (!this._loadingOverlay) return;
const cs = this.canvas.style;
const os = this._loadingOverlay.style;
if (os.left !== cs.left) os.left = cs.left;
if (os.top !== cs.top) os.top = cs.top;
if (os.width !== cs.width) os.width = cs.width;
if (os.height !== cs.height) os.height = cs.height;
};
}
_stepLoadingProgress(status) {
if (!this._loadingFill) return;
this._loadingSteps = Math.min(this._loadingSteps + 1, this._loadingTotalSteps);
this._loadingFill.style.width = ((this._loadingSteps / this._loadingTotalSteps) * 100) + '%';
if (status != null && this._loadingStatus) this._loadingStatus.textContent = status;
}
_setLoadingStatus(text) {
if (this._loadingStatus) this._loadingStatus.textContent = text;
}
_attachLoadingOverlay() {
if (!this._loadingOverlay || this._loadingOverlay.parentElement) return;
const parent = this.canvas.parentElement;
if (parent) {
parent.insertBefore(this._loadingOverlay, this.canvas.nextSibling);
this._syncLoadingOverlay();
}
}
_dismissLoadingOverlay() {
const overlay = this._loadingOverlay;
if (!overlay) return;
this._loadingOverlay = null;
this._loadingFill = null;
this._loadingStatus = null;
const fill = overlay.querySelector('div > div');
if (fill) fill.style.width = '100%';
overlay.style.transition = 'opacity 0.4s ease';
setTimeout(() => {
overlay.style.opacity = '0';
setTimeout(() => { if (overlay.parentElement) overlay.parentElement.removeChild(overlay); }, 450);
}, 250);
}
attachToStage() {
this._tryAttach();
if (!this._docObserver) {
this._docObserver = new MutationObserver(() => {
const stageCanvas = Scratch.renderer.canvas;
if (
(stageCanvas && stageCanvas.parentElement !== this._attachedParent) ||
!this.canvas.isConnected
) {
this._tryAttach();
}
});
this._docObserver.observe(document.body, {
childList: true,
subtree: true
});
}
}
_tryAttach() {
const stageCanvas = Scratch.renderer.canvas
if (!stageCanvas) {
setTimeout(() => this._tryAttach(), 500);
return;
}
const canvasParent = stageCanvas.parentElement;
this._attachedParent = canvasParent;
const sortLayer = () => {
const stageEl = Scratch.renderer.canvas;
const currentParent = (stageEl && stageEl.parentElement)
|| document.querySelector('[class*="stage_stage_"] canvas, .sc-layers canvas.sc-canvas')?.parentElement;
if (!currentParent) return;
const monitorWrapper = currentParent.querySelector('[class*="monitor-wrapper_"]');
const customOverlays = currentParent.querySelector('[class*="custom-overlays_"]');
const scratchOverlays = currentParent.querySelector('.scratch-render-overlays');
const targetReference = monitorWrapper || customOverlays || scratchOverlays;
if (targetReference) {
if (this.canvas.nextSibling !== targetReference) {
currentParent.insertBefore(this.canvas, targetReference);
}
} else {
if (this.canvas.parentElement !== currentParent) {
currentParent.appendChild(this.canvas);
}
}
if (this.lightCanvas && this.canvas.parentElement === currentParent) {
const wantNext = this.canvas.nextSibling;
if (this.lightCanvas.parentElement !== currentParent || this.lightCanvas !== wantNext) {
if (this.lightCanvas.nextSibling !== wantNext) {
currentParent.insertBefore(this.lightCanvas, wantNext);
}
}
}
};
sortLayer();
this._attachLoadingOverlay();
if (this._setupResizeObserver) this._setupResizeObserver();
this._markDirty();
}
_init() {
if (typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined') {
try {
const blob = new Blob([WORKER_SRC], {
type: 'application/javascript'
});
const url = URL.createObjectURL(blob);
this._worker = new Worker(url);
URL.revokeObjectURL(url);
this._displayCtx = this.canvas.getContext('2d');
this._displayCtx.imageSmoothingEnabled = false;
this._worker.onmessage = ({
data: msg
}) => {
if (msg.type === 'ready') {
this._stepLoadingProgress('着色器编译完成 / Shaders compiled');
this._mode = 'worker';
this._workerReady = true;
if (this._pendingRender) {
this._workerBusy = true;
this._worker.postMessage(this._pendingRender);
this._pendingRender = null;
}
} else if (msg.type === 'frame') {
this._workerBusy = false;
const list = msg.bitmaps || (msg.bitmap ? [msg.bitmap] : []);
const passes = this._layered() ? [1, 2] : [0];
for (let pi = 0; pi < list.length && pi < passes.length; pi++) {
const mode = passes[pi];
if (this._bitmaps[mode]) { try { this._bitmaps[mode].close(); } catch (e) {} }
this._bitmaps[mode] = list[pi];
}
const bmp0 = list[0];
if (bmp0) { this._lastBitmapPw = bmp0.width; this._lastBitmapPh = bmp0.height; }
const _w = Scratch.vm.runtime.stageWidth || 480;
const _h = Scratch.vm.runtime.stageHeight || 360;
this._present(_w, _h, this._lastBitmapPw || 1, this._lastBitmapPh || 1, null);
this._dismissLoadingOverlay();
if (this._nextRender) {
const next = this._nextRender;
this._nextRender = null;
this._workerBusy = true;
this._worker.postMessage(next);
}
} else if (msg.type === 'error') {
this._worker.terminate();
this._worker = null;
this._displayCtx = null;
this._dismissLoadingOverlay();
this._initMainThread();
}
};
this._worker.onerror = (e) => {
this._worker = null;
this._displayCtx = null;
this._dismissLoadingOverlay();
this._initMainThread();
};
const w = Scratch.vm.runtime.stageWidth;
const h = Scratch.vm.runtime.stageHeight;
this._worker.postMessage({
type: 'init',
w,
h
});
this._stepLoadingProgress('正在初始化渲染 Worker / Initialising render worker');
return;
} catch (e) {
if (this._worker) {
this._worker.terminate();
this._worker = null;
}
this._displayCtx = null;
}
}
this._initMainThread();
}
_initMainThread() {
try {
const w = Scratch.vm.runtime.stageWidth || 480;
const h = Scratch.vm.runtime.stageHeight || 360;
const oc = new OffscreenCanvas(w, h);
this._stepLoadingProgress('正在创建离屏画布 / Creating offscreen canvas');
const gl = oc.getContext('webgl2', {
alpha: true,
premultipliedAlpha: true,
antialias: false,
depth: false,
stencil: false
});
if (!gl) throw new Error('getContext("webgl2") returned null');
this._glOffscreen = oc;
this._gl = gl;
this._stepLoadingProgress('正在构建 GL 渲染管线 / Building GL pipeline');
this._glState = buildGLState(gl);
this._displayCtx = this.canvas.getContext('2d');
this._displayCtx.imageSmoothingEnabled = false;
this._mode = 'main';
this._dismissLoadingOverlay();
} catch (e) {
this._mode = 'none';
this._dismissLoadingOverlay();
}
}
_switchRenderThread(target) {
if (target === 'worker' && this._mode !== 'worker') {
if (this._gl) {
this._gl = null;
this._glState = null;
this._glOffscreen = null;
}
if (this._worker) {
this._worker.terminate();
this._worker = null;
}
this._workerReady = false;
this._workerBusy = false;
this._nextRender = null;
this._pendingRender = null;
this._displayCtx = null;
this._mode = 'none';
this._init();
} else if (target === 'main' && this._mode !== 'main') {
if (this._worker) {
this._worker.terminate();
this._worker = null;
}
this._workerReady = false;
this._workerBusy = false;
this._nextRender = null;
this._pendingRender = null;
this._displayCtx = null;
this._mode = 'none';
this._initMainThread();
}
this._markDirty();
}
_getSpriteMenuItems() {
const editingTarget = Scratch.vm.editingTarget;
const myselfName = (editingTarget && !editingTarget.isStage)
? editingTarget.sprite.name
: null;
const sprites = Scratch.vm.runtime.targets
.filter(t => !t.isStage && t.sprite.name !== myselfName)
.map(t => t.sprite.name);
const items = [{ text: '自身 / myself', value: '_myself_' }];
for (const name of sprites) items.push({ text: name, value: name });
return items;
}
_resolveTarget(spriteName, util) {
if (spriteName === '_myself_') {
const t = (util && util.target) ? util.target : null;
return (t && !t.isStage) ? t : null;
}
return Scratch.vm.runtime.targets.find(
t => !t.isStage && t.sprite.name === spriteName
) || null;
}
_setupResizeObserver() {
if (this._resizeObserver) this._resizeObserver.disconnect();
const renderer = Scratch.renderer;
const glCanvas = Scratch.renderer.canvas;
if (!glCanvas) {
setTimeout(() => this._setupResizeObserver(), 200);
return;
}
this._resizeObserver = new ResizeObserver(() => {
this._syncCanvasPosition();
this._markDirty();
this._render();
});
this._resizeObserver.observe(glCanvas);
}
_syncCanvasPosition() {
const renderer = Scratch.renderer;
const glCanvas = Scratch.renderer.canvas;
if (!glCanvas) {
if (!this._syncRetryPending) {
this._syncRetryPending = true;
setTimeout(() => {
this._syncRetryPending = false;
this._tryAttach();
this._syncCanvasPosition();
this._markDirty();
}, 200);
}
return;
}
const cs = this.canvas.style;
const parent = this.canvas.parentElement;
const glRect = glCanvas.getBoundingClientRect();
let l, t;
if (parent) {
const parentRect = parent.getBoundingClientRect();
l = (glRect.left - parentRect.left) + 'px';
t = (glRect.top - parentRect.top) + 'px';
} else {
l = glCanvas.offsetLeft + 'px';
t = glCanvas.offsetTop + 'px';
}
const W = Math.ceil(glRect.width) + 'px';
const H = Math.ceil(glRect.height) + 'px';
if (cs.left !== l) cs.left = l;
if (cs.top !== t) cs.top = t;
if (cs.width !== W) cs.width = W;
if (cs.height !== H) cs.height = H;
const lcs = this.lightCanvas.style;
if (lcs.left !== l) lcs.left = l;
if (lcs.top !== t) lcs.top = t;
if (lcs.width !== W) lcs.width = W;
if (lcs.height !== H) lcs.height = H;
if (this._syncLoadingOverlay) this._syncLoadingOverlay();
const ow = glCanvas.offsetWidth;
const oh = glCanvas.offsetHeight;
if (ow > 0 && oh > 0) {
const w = Scratch.vm.runtime.stageWidth || 480;
const h = Scratch.vm.runtime.stageHeight || 360;
const dpr = window.devicePixelRatio || 1;
this._cachedNativeDpr = (ow / w) * dpr;
this._cachedPw = Math.max(1, Math.round(w * this._cachedNativeDpr));
this._cachedPh = Math.max(1, Math.round(h * this._cachedNativeDpr));
}
}
_getTarget(name) {
return Scratch.vm.runtime.targets.find(t => !t.isStage && t.sprite.name === name) || null;
}
_getEffectiveExclusionSet() {
const allTargets = Scratch.vm.runtime.targets.filter(t => !t.isStage);
const byId = new Map();
for (const t of allTargets) byId.set(t.id, t);
const result = new Set();
const inclusionSet = this.inclusionMode === 'Blacklist' ? null : new Set(this._inclusionList);
const blacklistSet = this.inclusionMode === 'Blacklist' ? new Set(this._inclusionList) : null;
for (const t of allTargets) {
if (this._excludedNames.has(t.sprite.name)) {
result.add(t);
}
if (this.inclusionMode === 'Blacklist') {
if (blacklistSet.has(t.sprite.name)) result.add(t);
} else {
if (!inclusionSet.has(t.sprite.name)) result.add(t);
}
}
for (const id of this._excludedTargetIds) {
const t = byId.get(id);
if (t) result.add(t);
}
for (const id of this._includedTargetIds) {
const t = byId.get(id);
if (t) result.delete(t);
}
return result;
}
_applyCutouts(ctx, w, h, pw, ph, precomputedExclusions) {
const effectiveExclusions = precomputedExclusions || this._getEffectiveExclusionSet();
if (effectiveExclusions.size === 0) return;
const renderer = Scratch.renderer;
if (!renderer || typeof renderer.extractDrawableScreenSpace !== 'function') return;
const glCanvas = Scratch.renderer.canvas;
if (!glCanvas) return;
const scaleX = pw / glCanvas.offsetWidth;
const scaleY = ph / glCanvas.offsetHeight;
const allTargets = Scratch.vm.runtime.targets.filter(t => !t.isStage);
const drawList = renderer._drawList;
const drawOrder = drawList
? new Map(drawList.map((id, idx) => [id, idx]))
: null;
const getLayerIndex = t =>
drawOrder && t.drawableID != null
? (drawOrder.get(t.drawableID) ?? -1)
: -1;
const sortedExclusions = [...effectiveExclusions].sort(
(a, b) => getLayerIndex(a) - getLayerIndex(b)
);
const extractionCache = new Map();
const extractSprite = target => {
if (!target || !target.visible || target.drawableID == null) return null;
if (extractionCache.has(target.drawableID)) return extractionCache.get(target.drawableID);
let result = null;
try {
const extracted = renderer.extractDrawableScreenSpace(target.drawableID);
const imageData = extracted && (extracted.imageData || extracted.data);
if (imageData && imageData.width > 0 && imageData.height > 0) {
const { x, y, width, height } = extracted;
if (width > 0 && height > 0) {
const iw = imageData.width;
const ih = imageData.height;
const raw = imageData.data;
const straight = new Uint8ClampedArray(raw.length);
for (let i = 0; i < raw.length; i += 4) {
const a = raw[i + 3];
if (a === 0) continue;
const inv = 255 / a;
straight[i] = Math.min(255, raw[i] * inv);
straight[i + 1] = Math.min(255, raw[i + 1] * inv);
straight[i + 2] = Math.min(255, raw[i + 2] * inv);
straight[i + 3] = a;
}
const src = new OffscreenCanvas(iw, ih);
src.getContext('2d').putImageData(new ImageData(straight, iw, ih), 0, 0);
result = { src, x: x * scaleX, y: y * scaleY, w: width * scaleX, h: height * scaleY, layerIdx: getLayerIndex(target) };
}
}
} catch (e) { result = null; }
extractionCache.set(target.drawableID, result);
return result;
};
const minExclusionLayerIdx = sortedExclusions.reduce(
(min, t) => Math.min(min, getLayerIndex(t)), Infinity
);
const aboveCandidates = allTargets.filter(t =>
t.visible &&
t.drawableID != null &&
!effectiveExclusions.has(t) &&
getLayerIndex(t) > minExclusionLayerIdx
);
for (const target of sortedExclusions) {
const sprite = extractSprite(target);
if (!sprite) continue;
const maskCanvas = new OffscreenCanvas(pw, ph);
const maskCtx = maskCanvas.getContext('2d');
maskCtx.drawImage(sprite.src, sprite.x, sprite.y, sprite.w, sprite.h);
const aboveTargets = aboveCandidates.filter(t => getLayerIndex(t) > sprite.layerIdx);
if (aboveTargets.length > 0) {
maskCtx.globalCompositeOperation = 'destination-out';
for (const above of aboveTargets) {
const aboveSprite = extractSprite(above);
if (!aboveSprite) continue;
maskCtx.drawImage(aboveSprite.src, aboveSprite.x, aboveSprite.y, aboveSprite.w, aboveSprite.h);
}
}
ctx.save();
ctx.globalCompositeOperation = 'destination-out';
ctx.imageSmoothingEnabled = true;
ctx.imageSmoothingQuality = 'high';
ctx.drawImage(maskCanvas, 0, 0);
ctx.restore();
}
}
_drawBitmapPixelated(ctx, bitmap, pw, ph) {
if (!this.pixelated) {
ctx.drawImage(bitmap, 0, 0);
return;
}
const scale = this._cachedNativeDpr || 1;
const ps = Math.max(1, Math.round(this.pixelSize * scale));
const sw = Math.max(1, Math.round(pw / ps));
const sh = Math.max(1, Math.round(ph / ps));
const tmp = new OffscreenCanvas(sw, sh);
const tc = tmp.getContext('2d');
tc.imageSmoothingEnabled = false;
tc.drawImage(bitmap, 0, 0, sw, sh);
ctx.imageSmoothingEnabled = false;
ctx.drawImage(tmp, 0, 0, pw, ph);
}
setSpriteExcluded(args, util) {
const state = Scratch.Cast.toString(args.STATE);
const myselfTarget = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
if (myselfTarget) {
if (state === 'excluded') {
this._excludedTargetIds.add(myselfTarget.id);
this._includedTargetIds.delete(myselfTarget.id);
} else {
this._excludedTargetIds.delete(myselfTarget.id);
this._includedTargetIds.add(myselfTarget.id);
}
} else {
const name = Scratch.Cast.toString(args.SPRITE);
if (state === 'excluded') {
this._excludedNames.add(name);
} else {
this._excludedNames.delete(name);
}
}
this._markDirty();
}
isSpriteExcluded(args, util) {
const myselfTarget = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
if (myselfTarget) {
return this._excludedTargetIds.has(myselfTarget.id);
}
const name = myselfTarget ? myselfTarget.sprite.name : Scratch.Cast.toString(args.SPRITE);
return this._excludedNames.has(name);
}
_checkTouchingLight(target, li, sensitivity) {
const s = Math.min(100, Math.max(0, sensitivity)) / 100;
const sx = target.x;
const sy = target.y;
const lx = li.x;
const ly = li.y;
if (li.type === 'point') {
const dist = Math.sqrt((sx - lx) ** 2 + (sy - ly) ** 2);
return dist <= li.radius * s;
} else if (li.type === 'area') {
const hw = (li.width || 0) * s / 2;
const hh = (li.height || 0) * s / 2;
return sx >= lx - hw && sx <= lx + hw && sy >= ly - hh && sy <= ly + hh;
} else if (li.type === 'spot') {
const dx = sx - lx;
const dy = sy - ly;
const dist = Math.sqrt(dx * dx + dy * dy);
if (dist >= li.radius * s) return false;
const angle = Math.atan2(dy, dx);
const dirRad = (90 - li.direction) * (Math.PI / 180);
const delta = Math.abs(((angle - dirRad + Math.PI) % (2 * Math.PI)) - Math.PI);
return delta <= li.arc * (Math.PI / 180);
}
return false;
}
spriteTouchingLight(args, util) {
const li = this.lights[Scratch.Cast.toString(args.LIGHT)];
if (!li) return false;
const target = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
if (!target) return false;
return this._checkTouchingLight(target, li, 100);
}
spriteTouchingLightSensitivity(args, util) {
const li = this.lights[Scratch.Cast.toString(args.LIGHT)];
if (!li) return false;
const target = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
if (!target) return false;
const sensitivity = Math.min(100, Math.max(0, Scratch.Cast.toNumber(args.SENSITIVITY)));
return this._checkTouchingLight(target, li, sensitivity);
}
_pointFalloff(t) {
if (t < 0.10) return 0.95 + (0.80 - 0.95) * (t / 0.10);
if (t < 0.25) return 0.80 + (0.50 - 0.80) * ((t - 0.10) / 0.15);
if (t < 0.45) return 0.50 + (0.25 - 0.50) * ((t - 0.25) / 0.20);
if (t < 0.65) return 0.25 + (0.10 - 0.25) * ((t - 0.45) / 0.20);
if (t < 0.85) return 0.10 + (0.03 - 0.10) * ((t - 0.65) / 0.20);
return 0.03 + (0.00 - 0.03) * ((t - 0.85) / 0.15);
}
_areaFalloff(t) {
if (t < 0.25) return 0.95 + (0.55 - 0.95) * (t / 0.25);
if (t < 0.55) return 0.55 + (0.20 - 0.55) * ((t - 0.25) / 0.30);
if (t < 0.80) return 0.20 + (0.05 - 0.20) * ((t - 0.55) / 0.25);
return 0.05 + (0.00 - 0.05) * ((t - 0.80) / 0.20);
}
_syncLightBindings() {
if (!this.lightBindings) this.lightBindings = new Map();
if (this._styleTransition === undefined) this._styleTransition = null;
const hasBindings = this.lightBindings.size > 0;
const hasTransition = this._styleTransition !== null;
if (!hasBindings && !hasTransition) return;
if (hasBindings) {
const allTargets = Scratch.vm.runtime.targets;
for (const target of allTargets) {
if (target.isStage || target.isOriginal) continue;
if (this.lightBindings.has(target.id)) continue;
const orig = target.original;
if (!orig) continue;
const parentBinding = this.lightBindings.get(orig.id);
if (!parentBinding) continue;
const parentLight = this.lights[parentBinding.lightId];
if (!parentLight) continue;
const lightId = '__bound_' + target.id;
this.lights[lightId] = Object.assign({}, parentLight, { x: target.x, y: target.y });
this.lightBindings.set(target.id, { lightId: lightId, kind: parentBinding.kind });
}
for (const entry of this.lightBindings) {
const targetId = entry[0];
const binding = entry[1];
let target = null;
for (let i = 0; i < allTargets.length; i++) {
if (allTargets[i].id === targetId) { target = allTargets[i]; break; }
}
if (!target) {
delete this.lights[binding.lightId];
this.lightBindings.delete(targetId);
continue;
}
const li = this.lights[binding.lightId];
if (li) {
li.x = target.x;
li.y = target.y;
}
}
}
if (hasTransition) {
const t = this._styleTransition;
const elapsed = performance.now() - t.startTime;
const p = Math.min(1, elapsed / t.duration);
const from = t.from;
const to = t.to;
const fRGB = this.hexToRgb(from.ambient);
const tRGB = this.hexToRgb(to.ambient);
const r = Math.round((fRGB[0] + (tRGB[0] - fRGB[0]) * p) * 255);
const g = Math.round((fRGB[1] + (tRGB[1] - fRGB[1]) * p) * 255);
const b = Math.round((fRGB[2] + (tRGB[2] - fRGB[2]) * p) * 255);
this.ambient = '#' + [r, g, b].map(function (v) {
return v.toString(16).padStart(2, '0');
}).join('');
this._ambientRGB = [r / 255, g / 255, b / 255];
const NUM_KEYS = ['exposure', 'vignette', 'bloomAmount', 'bloomRadius',
'bloomThreshold', 'contrast', 'colorTemp', 'shadowSoft'];
for (let i = 0; i < NUM_KEYS.length; i++) {
const k = NUM_KEYS[i];
if (typeof to[k] === 'number' && typeof from[k] === 'number') {
this[k] = from[k] + (to[k] - from[k]) * p;
}
}
if (p >= 1) this._styleTransition = null;
}
this._markDirty();
}
bindSelfLight(args, util) {
const target = util && util.target;
if (!target || target.isStage) return;
const kindKey = Scratch.Cast.toString(args.KIND);
const kind = LIGHT_KINDS[kindKey] || LIGHT_KINDS.point;
const radiusIn = Scratch.Cast.toNumber(args.RADIUS);
const intensityIn = Scratch.Cast.toNumber(args.INTENSITY);
const lightId = '__bound_' + target.id;
const li = {
type: kind.shape,
ltype: kind.ltype,
x: target.x,
y: target.y,
color: kind.color,
radius: radiusIn > 0 ? radiusIn : kind.radius,
width: kind.width,
height: kind.height,
direction: kind.direction,
arc: kind.arc,
softness: kind.softness,
intensity: (isFinite(intensityIn) && intensityIn > 0) ? intensityIn : 1
};
this._cacheRGB(li, li.color);
this.lights[lightId] = li;
this.lightBindings.set(target.id, { lightId: lightId, kind: kindKey });
this._markDirty();
}
unbindSelfLight(args, util) {
const target = util && util.target;
if (!target) return;
const binding = this.lightBindings.get(target.id);
if (binding) {
delete this.lights[binding.lightId];
this.lightBindings.delete(target.id);
this._markDirty();
}
}
_brightnessAt(x, y) {
const amb = this._ambientRGB || [0.2, 0.2, 0.2];
let total = amb[0] * 0.299 + amb[1] * 0.587 + amb[2] * 0.114;
for (const key in this.lights) {
if (!Object.prototype.hasOwnProperty.call(this.lights, key)) continue;
const li = this.lights[key];
if (!li) continue;
const dx = x - (li.x || 0);
const dy = y - (li.y || 0);
const d = Math.sqrt(dx * dx + dy * dy);
const R = li.radius || 0;
const lt = li.ltype || 0;
let lum = 0;
if (lt === 0 || lt === 3 || lt === 4 || lt === 5 || lt === 6 || lt === 9 || lt === 10) {
if (R <= 0 || d >= R) continue;
lum = this._pointFalloff(d / R);
} else if (lt === 2 || lt === 7 || lt === 8) {
const hw = (li.width || 0) / 2;
const hh = (li.height || 0) / 2;
const soft = li.softness || 0;
const sdfX = Math.abs(dx) - hw;
const sdfY = Math.abs(dy) - hh;
const sdf = Math.sqrt(Math.max(sdfX, 0) * Math.max(sdfX, 0) + Math.max(sdfY, 0) * Math.max(sdfY, 0))
+ Math.min(Math.max(sdfX, sdfY), 0);
if (sdf <= 0) lum = 0.95;
else if (sdf < soft) lum = this._areaFalloff(sdf / soft);
else continue;
} else if (lt === 1 || lt === 11 || lt === 12) {
if (R <= 0 || d >= R) continue;
const angle = Math.atan2(dy, dx);
const dirRad = (90 - (li.direction || 0)) * Math.PI / 180;
const arcRad = ((li.arc || 40)) * Math.PI / 180;
const delta = Math.abs(((angle - dirRad + Math.PI) % (2 * Math.PI)) - Math.PI);
if (delta > arcRad) continue;
lum = this._pointFalloff(d / R) * (1 - delta / arcRad);
}
const inten = (typeof li.intensity === 'number') ? li.intensity : 1;
if (inten <= 0) continue;
const r = (typeof li.cr === 'number') ? li.cr : 1;
const g = (typeof li.cg === 'number') ? li.cg : 1;
const b = (typeof li.cb === 'number') ? li.cb : 1;
total += lum * inten * (r * 0.299 + g * 0.587 + b * 0.114);
}
return Math.min(100, Math.round(total * 100));
}
brightnessAtSprite(args, util) {
const target = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
if (!target) return 0;
return this._brightnessAt(target.x, target.y);
}
isLit(args, util) {
const target = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
if (!target) return false;
const threshold = Scratch.Cast.toNumber(args.THRESHOLD);
return this._brightnessAt(target.x, target.y) >= threshold;
}
transitionStyle(args) {
const key = Scratch.Cast.toString(args.STYLE);
const target = STYLES[key];
if (!target) return;
const from = {
ambient: this.ambient,
exposure: this.exposure,
vignette: this.vignette,
bloomAmount: this.bloomAmount,
bloomRadius: this.bloomRadius,
bloomThreshold: this.bloomThreshold,
contrast: this.contrast,
colorTemp: this.colorTemp,
shadowSoft: this.shadowSoft
};
this._styleTransition = {
from: from,
to: Object.assign({}, target),
duration: Math.max(0.05, Scratch.Cast.toNumber(args.SECS)) * 1000,
startTime: performance.now()
};
this._markDirty();
}
hexToRgb(hex) {
const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [1, 1, 1];
}
_getCameraState() {
return this._getCameraStateByName(this.cameraFollowName || 'default');
}
_getCameraStateByName(name) {
if (!isPenguinMod) return null;
const runtime = Scratch.vm.runtime;
if (typeof runtime.getCamera !== 'function') return null;
try {
return runtime.getCamera(name);
} catch (e) {
return null;
}
}
setCameraFollow(args) {
this.cameraFollow = Scratch.Cast.toString(args.STATE) === 'on';
this._markDirty();
}
setCameraFollowName(args) {
this.cameraFollowName = Scratch.Cast.toString(args.NAME) || 'default';
this._markDirty();
}
setLightCameraFollow(args) {
const id = Scratch.Cast.toString(args.ID);
const state = Scratch.Cast.toString(args.STATE);
if (!Object.prototype.hasOwnProperty.call(this.lights, id)) return;
if (state === 'none') {
this.lights[id].cameraOverride = 'none';
} else if (state === 'global') {
this.lights[id].cameraOverride = null;
} else if (state === 'custom') {
if (this.lights[id].cameraOverride === null || this.lights[id].cameraOverride === 'none') {
this.lights[id].cameraOverride = this.cameraFollowName || 'default';
}
}
this._markDirty();
}
setLightCameraName(args) {
const id = Scratch.Cast.toString(args.ID);
const name = Scratch.Cast.toString(args.NAME) || 'default';
if (!Object.prototype.hasOwnProperty.call(this.lights, id)) return;
this.lights[id].cameraOverride = name;
this._markDirty();
}
getLightCameraFollow(args) {
const id = Scratch.Cast.toString(args.ID);
if (!Object.prototype.hasOwnProperty.call(this.lights, id)) return '';
const ov = this.lights[id].cameraOverride;
if (ov === null || ov === undefined) return 'global';
if (ov === 'none') return 'none';
return ov;
}
_fillUBOData(w, h) {
const lights = Object.values(this.lights);
const n = lights.length;
const needed = n * 16;
if (!this._uboData || this._uboData.length < needed) {
this._uboData = new Float32Array(Math.max(needed, 16));
}
const buf = this._uboData;
let globalCamX = 0, globalCamY = 0, globalCamScale = 1, globalCamDirRad = 0;
if (this.cameraFollow && isPenguinMod) {
const cam = this._getCameraState();
if (cam) {
globalCamX = cam.pos[0];
globalCamY = cam.pos[1];
globalCamScale = 1 / (cam.scale || 1);
globalCamDirRad = cam.dir * (Math.PI / 180);
}
}
const _camCache = {};
const _resolveCamera = (name) => {
if (_camCache[name] !== undefined) return _camCache[name];
const cam = this._getCameraStateByName(name);
_camCache[name] = cam;
return cam;
};
for (let i = 0; i < n; i++) {
const li = lights[i];
const base = i * 16;
let camX = globalCamX, camY = globalCamY, camScale = globalCamScale, camDirRad = globalCamDirRad;
if (isPenguinMod && li.cameraOverride !== undefined && li.cameraOverride !== null) {
if (li.cameraOverride === 'none') {
camX = 0; camY = 0; camScale = 1; camDirRad = 0;
} else {
const cam = _resolveCamera(li.cameraOverride);
if (cam) {
camX = cam.pos[0];
camY = cam.pos[1];
camScale = 1 / (cam.scale || 1);
camDirRad = cam.dir * (Math.PI / 180);
} else {
camX = 0; camY = 0; camScale = 1; camDirRad = 0;
}
}
}
const cosA = Math.cos(camDirRad);
const sinA = Math.sin(camDirRad);
let sx0 = li.x;
let sy0 = li.y;
if (li.followName) {
const ft = this._findTargetByName(li.followName);
if (ft) { sx0 = ft.x; sy0 = ft.y; }
}
let lx = sx0 - camX;
let ly = sy0 - camY;
const rx = (lx * cosA - ly * sinA) / camScale;
const ry = (lx * sinA + ly * cosA) / camScale;
buf[base] = rx + w * 0.5;
buf[base + 1] = h * 0.5 - ry;
buf[base + 2] = li.ltype;
buf[base + 3] = (li.radius || 0) / camScale;
buf[base + 4] = li.cr;
buf[base + 5] = li.cg;
buf[base + 6] = li.cb;
buf[base + 7] = li.softness || 0;
buf[base + 8] = (li.width || 0) / camScale;
buf[base + 9] = (li.height || 0) / camScale;
buf[base + 10] = (li.direction - 90) * (Math.PI / 180) - camDirRad;
buf[base + 11] = (Math.abs(li.arc) / 2) * (Math.PI / 180);
const inten = (typeof li.intensity === 'number' && isFinite(li.intensity)) ? li.intensity : 1;
buf[base + 12] = Math.max(0, inten);
buf[base + 13] = 0;
buf[base + 14] = 0;
buf[base + 15] = 0;
}
return n;
}
_nowSeconds() {
try {
const t = (typeof performance !== 'undefined' && performance && performance.now)
? performance.now()
: Date.now();
return t / 1000;
} catch (e) {
return 0;
}
}
_hasFollowingLight() {
for (const k in this.lights) {
if (!Object.prototype.hasOwnProperty.call(this.lights, k)) continue;
const li = this.lights[k];
if (li && li.followName) return true;
}
return false;
}
_absorbFor(target) {
const name = target && target.sprite && target.sprite.name;
if (name && Object.prototype.hasOwnProperty.call(this.absorbBySprite, name)) {
return this.absorbBySprite[name];
}
return this.spriteAbsorb;
}
_hasAnimatedLights() {
for (const k in this.lights) {
if (!Object.prototype.hasOwnProperty.call(this.lights, k)) continue;
const li = this.lights[k];
if (li && ANIMATED_LTYPES[li.ltype] === 1) return true;
}
return false;
}
_markDirty() {
this._dirty = true;
}
_findTargetByName(name) {
try {
const targets = Scratch.vm.runtime.targets || [];
for (let i = 0; i < targets.length; i++) {
const t = targets[i];
if (t && !t.isStage && t.isOriginal && t.sprite && t.sprite.name === name) return t;
}
} catch (e) { }
return null;
}
_fillOccluders(w, h) {
this._occData = null;
if (!this.shadows) return 0;
const rects = [];
for (const k in this.occluders) {
if (!Object.prototype.hasOwnProperty.call(this.occluders, k)) continue;
const r = this.occluders[k];
if (r && r.w > 0 && r.h > 0) rects.push(r);
}
if (this.autoOccluders && rects.length < 16) {
try {
const targets = Scratch.vm.runtime.targets || [];
for (let i = 0; i < targets.length && rects.length < 16; i++) {
const t = targets[i];
if (!t || t.isStage || t.visible === false) continue;
let b = null;
try { b = t.getBounds ? t.getBounds() : null; } catch (e) { b = null; }
if (!b) continue;
const ww = b.right - b.left;
const hh = b.bottom - b.top;
if (!(ww > 0) || !(hh > 0)) continue;
rects.push({ x: (b.left + b.right) / 2, y: (b.bottom + b.top) / 2, w: ww, h: hh });
}
} catch (e) { }
}
if (!rects.length) return 0;
let camX = 0, camY = 0, camScale = 1, camDirRad = 0;
if (this.cameraFollow && isPenguinMod) {
const cam = this._getCameraState();
if (cam) {
camX = cam.pos[0];
camY = cam.pos[1];
camScale = 1 / (cam.scale || 1);
camDirRad = cam.dir * (Math.PI / 180);
}
}
const cosA = Math.cos(camDirRad);
const sinA = Math.sin(camDirRad);
const needed = rects.length * 4;
if (!this._occBuf || this._occBuf.length < needed) this._occBuf = new Float32Array(needed);
const data = this._occBuf;
for (let i = 0; i < rects.length; i++) {
const r = rects[i];
const hw = r.w * 0.5;
const hh = r.h * 0.5;
let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
for (let c = 0; c < 4; c++) {
const sx = r.x + ((c === 0 || c === 3) ? -hw : hw);
const sy = r.y + (c < 2 ? -hh : hh);
const lx = sx - camX;
const ly = sy - camY;
const rx = (lx * cosA - ly * sinA) / camScale;
const ry = (lx * sinA + ly * cosA) / camScale;
const px = rx + w * 0.5;
const py = h * 0.5 - ry;
if (px < minX) minX = px;
if (px > maxX) maxX = px;
if (py < minY) minY = py;
if (py > maxY) maxY = py;
}
data[i * 4] = minX;
data[i * 4 + 1] = minY;
data[i * 4 + 2] = maxX;
data[i * 4 + 3] = maxY;
}
this._occData = (data.length === needed) ? data : data.subarray(0, needed);
return rects.length;
}
_render() {
if (this._mode === 'none') return;
const effectiveExclusions = this._getEffectiveExclusionSet();
const hasCutouts = effectiveExclusions.size > 0;
const dynamic = this.spriteShadows || this.autoOccluders || this._hasFollowingLight();
const animated = this._hasAnimatedLights() || dynamic;
const needsFrame = this._dirty || hasCutouts || animated || (this.cameraFollow && isPenguinMod);
if (!needsFrame) return;
this._syncCanvasPosition();
const w = Scratch.vm.runtime.stageWidth || 480;
const h = Scratch.vm.runtime.stageHeight || 360;
this._fillOccluders(w, h);
const renderer = Scratch.renderer;
const glCanvas = Scratch.renderer.canvas;
if (this._cachedPw === 0 && glCanvas && glCanvas.offsetWidth > 0) {
this._syncCanvasPosition();
}
const pw = this._cachedPw || Math.max(1, Math.round(w * Math.min(window.devicePixelRatio || 1, 3)));
const ph = this._cachedPh || Math.max(1, Math.round(h * Math.min(window.devicePixelRatio || 1, 3)));
if (this.canvas.style.imageRendering !== '') {
this.canvas.style.imageRendering = '';
}
const targetOpacity = String(this.shadowOpacity);
if (this.canvas.style.opacity !== targetOpacity) {
this.canvas.style.opacity = targetOpacity;
}
const layered = this._layered();
const passes = layered ? [1, 2] : [0];
if (this._mode === 'worker') {
const needsWorkerRender = this._dirty || animated || (this.cameraFollow && isPenguinMod);
if (needsWorkerRender) {
this._dirty = false;
const n = this._fillUBOData(w, h);
this._buildMask(w, h);
const ambientRGB = this._ambientRGB;
const msg = {
type: 'render',
w, h, pw, ph,
visible: this.visible,
lightBuf: this._uboData,
n,
ambient: ambientRGB,
opacity: this.bgOpacity,
bloomAmount: this.bloomAmount,
bloomRadius: this.bloomRadius,
bloomThreshold: this.bloomThreshold,
contrast: this.contrast,
colorTemp: this.colorTemp,
time: this._nowSeconds(),
exposure: this.exposure,
vignette: this.vignette,
shadowSoft: this.shadowSoft,
nOcc: this._occData ? this._occData.length / 4 : 0,
occBuf: this._occData,
passes: passes,
useMask: this._maskBitmap ? 1 : 0,
selfLit: this.selfLit ? 1 : 0,
absorb: this.absorbDensity,
shadowSteps: this.shadowSteps,
maskBitmap: this._maskBitmap
};
this._maskBitmap = null;
const transfer = msg.maskBitmap ? [msg.maskBitmap] : [];
if (this._workerReady) {
if (this._workerBusy) {
this._nextRender = msg;
} else {
this._workerBusy = true;
this._worker.postMessage(msg, transfer);
}
} else {
this._pendingRender = msg;
}
}
this._present(w, h, pw, ph, effectiveExclusions);
return;
}
const oc = this._glOffscreen;
if (oc.width !== pw || oc.height !== ph) {
oc.width = pw;
oc.height = ph;
this._glState = buildGLState(this._gl);
this._freeBitmaps();
this._lastBitmapPw = 0;
this._lastBitmapPh = 0;
}
if (this._dirty || animated || (this.cameraFollow && isPenguinMod)) {
this._dirty = false;
const n = this._fillUBOData(w, h);
this._buildMask(w, h);
const ambientRGB = this._ambientRGB;
const gl = this._gl;
const {
prog,
vao,
u,
lightTex,
occTex,
maskTex
} = this._glState;
const occCount = this._occData ? this._occData.length / 4 : 0;
for (let pi = 0; pi < passes.length; pi++) {
const mode = passes[pi];
gl.viewport(0, 0, pw, ph);
gl.clearColor(0, 0, 0, 0);
gl.clear(gl.COLOR_BUFFER_BIT);
if (this.visible) {
gl.useProgram(prog);
gl.uniform2f(u.res, w, h);
gl.uniform3f(u.ambient, ambientRGB[0], ambientRGB[1], ambientRGB[2]);
gl.uniform1f(u.opacity, this.bgOpacity);
gl.uniform1i(u.nLights, n);
gl.uniform1f(u.bloomAmount, this.bloomAmount);
gl.uniform1f(u.bloomRadius, this.bloomRadius);
gl.uniform1f(u.bloomThreshold, this.bloomThreshold);
gl.uniform1f(u.contrast, this.contrast);
gl.uniform1f(u.colorTemp, this.colorTemp);
gl.uniform1f(u.time, this._nowSeconds());
gl.uniform1f(u.exposure, this.exposure);
gl.uniform1f(u.vignette, this.vignette);
gl.uniform1f(u.shadowSoft, this.shadowSoft);
gl.uniform1i(u.occTex, 1);
gl.uniform1i(u.maskTex, 2);
gl.uniform1i(u.nOcc, occCount);
gl.uniform1i(u.mode, mode);
gl.uniform1i(u.useMask, this._maskBitmap ? 1 : 0);
gl.uniform1i(u.selfLit, this.selfLit ? 1 : 0);
gl.uniform1f(u.absorb, this.absorbDensity);
gl.uniform1i(u.shadowSteps, this.shadowSteps);
if (n > 0) {
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_2D, lightTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, n, 0, gl.RGBA, gl.FLOAT, this._uboData);
gl.uniform1i(u.lightTex, 0);
}
if (occCount > 0) {
gl.activeTexture(gl.TEXTURE1);
gl.bindTexture(gl.TEXTURE_2D, occTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, occCount, 0, gl.RGBA, gl.FLOAT, this._occData);
gl.uniform1i(u.occTex, 1);
}
if (this._maskBitmap) {
gl.activeTexture(gl.TEXTURE2);
gl.bindTexture(gl.TEXTURE_2D, maskTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this._maskBitmap);
gl.uniform1i(u.maskTex, 2);
}
gl.bindVertexArray(vao);
gl.drawArrays(gl.TRIANGLES, 0, 6);
}
if (this._bitmaps[mode]) { try { this._bitmaps[mode].close(); } catch (e) {} }
this._bitmaps[mode] = oc.transferToImageBitmap();
}
this._lastBitmapPw = pw;
this._lastBitmapPh = ph;
if (this._maskBitmap) { try { this._maskBitmap.close(); } catch (e) {} this._maskBitmap = null; }
}
this._present(w, h, pw, ph, effectiveExclusions);
}
_layered() {
return this.layerMode !== 'mask';
}
_freeBitmaps() {
for (const k in this._bitmaps) {
if (!Object.prototype.hasOwnProperty.call(this._bitmaps, k)) continue;
try { this._bitmaps[k].close(); } catch (e) { }
delete this._bitmaps[k];
}
}
_present(w, h, pw, ph, exclusions) {
const layered = this._layered();
const mainMode = layered ? 1 : 0;
const targetBlend = layered ? 'multiply' : 'normal';
if (this.canvas.style.mixBlendMode !== targetBlend) {
this.canvas.style.mixBlendMode = targetBlend;
}
if (this.lightCanvas) {
const want = layered ? 'block' : 'none';
if (this.lightCanvas.style.display !== want) this.lightCanvas.style.display = want;
}
const ww = Math.max(1, pw | 0);
const hh = Math.max(1, ph | 0);
if (this.canvas.width !== ww || this.canvas.height !== hh) {
this.canvas.width = ww;
this.canvas.height = hh;
}
if (!this._displayCtx) return;
this._displayCtx.imageSmoothingEnabled = false;
this._displayCtx.clearRect(0, 0, ww, hh);
const mainBmp = this._bitmaps[mainMode];
if (mainBmp) this._drawBitmapPixelated(this._displayCtx, mainBmp, ww, hh);
const ex = exclusions || this._getEffectiveExclusionSet();
this._applyCutouts(this._displayCtx, w, h, ww, hh, ex);
if (this.lightCanvas && this._lightCtx) {
if (this.lightCanvas.width !== ww || this.lightCanvas.height !== hh) {
this.lightCanvas.width = ww;
this.lightCanvas.height = hh;
}
this._lightCtx.imageSmoothingEnabled = false;
this._lightCtx.clearRect(0, 0, ww, hh);
const lb = this._bitmaps[2];
if (layered && lb) this._drawBitmapPixelated(this._lightCtx, lb, ww, hh);
}
}
_costumeOf(t) {
try {
const costumes = t && t.sprite && t.sprite.costumes;
if (!costumes) return null;
return costumes[t.currentCostume] || null;
} catch (e) {
return null;
}
}
_costumeImage(costume) {
const asset = costume && costume.asset;
if (!asset || !asset.assetId) return null;
const id = asset.assetId;
if (this._imgCache.has(id)) return this._imgCache.get(id) || null;
if (this._imgLoading.has(id)) return null;
if (typeof Blob === 'undefined') return null;
const data = asset.data;
if (data === null || data === undefined) return null;
const fmt = String(asset.dataFormat || 'png').toLowerCase();
const isSvg = (fmt === 'svg');
const mime = isSvg ? 'image/svg+xml'
: (fmt === 'jpg' || fmt === 'jpeg') ? 'image/jpeg' : 'image/png';
let blob = null;
try { blob = new Blob([data], { type: mime }); } catch (e) { blob = null; }
if (!blob) { this._imgCache.set(id, null); return null; }
this._imgLoading.add(id);
if (isSvg || typeof createImageBitmap !== 'function') {
this._loadImageElement(id, blob);
return null;
}
try {
createImageBitmap(blob).then((bmp) => {
this._imgLoading.delete(id);
if (!bmp || !bmp.width || !bmp.height) {
this._loadImageElement(id, blob);
return;
}
if (this._imgCache.size > 64) this._imgCache.clear();
this._imgCache.set(id, bmp);
this._markDirty();
}).catch(() => {
this._loadImageElement(id, blob);
});
} catch (e) {
this._loadImageElement(id, blob);
}
return null;
}
_loadImageElement(id, blob) {
const finish = (value) => {
this._imgLoading.delete(id);
if (this._imgCache.size > 64) this._imgCache.clear();
this._imgCache.set(id, value || null);
if (value) this._markDirty();
};
if (typeof Image === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
finish(null);
return;
}
let url = null;
try { url = URL.createObjectURL(blob); } catch (e) { url = null; }
if (!url) { finish(null); return; }
const img = new Image();
try {
img.onload = () => {
const ok = img.width > 0 && img.height > 0;
try { URL.revokeObjectURL(url); } catch (e) { }
finish(ok ? img : null);
};
img.onerror = () => {
try { URL.revokeObjectURL(url); } catch (e) { }
finish(null);
};
img.src = url;
} catch (e) {
try { URL.revokeObjectURL(url); } catch (e2) { }
finish(null);
}
}
_imageFailed(costume) {
const asset = costume && costume.asset;
if (!asset || !asset.assetId) return false;
return this._imgCache.has(asset.assetId) && this._imgCache.get(asset.assetId) === null;
}
_cameraParams() {
let x = 0, y = 0, scale = 1, dirRad = 0;
if (this.cameraFollow && isPenguinMod) {
const cam = this._getCameraState();
if (cam) {
x = cam.pos[0];
y = cam.pos[1];
scale = 1 / (cam.scale || 1);
dirRad = cam.dir * (Math.PI / 180);
}
}
return { x: x, y: y, scale: scale, dirRad: dirRad };
}
_drawCostumeToMask(ctx, t, costume, img, absorb, w, h, cam) {
const cs = cam.scale || 1;
const ca = Math.cos(cam.dirRad);
const sa = Math.sin(cam.dirRad);
const a = ca / cs;
const c = -sa / cs;
const b = -sa / cs;
const d = -ca / cs;
const e = w * 0.5 - (ca * cam.x - sa * cam.y) / cs;
const f = h * 0.5 + (sa * cam.x + ca * cam.y) / cs;
const style = t.rotationStyle || 'all around';
const dir = (typeof t.direction === 'number') ? t.direction : 90;
let phi = 0;
let mirror = 1;
if (style === 'all around') {
phi = (90 - dir) * Math.PI / 180;
} else if (style === 'left-right') {
mirror = (dir < 0) ? -1 : 1;
}
const cosP = Math.cos(phi);
const sinP = Math.sin(phi);
const ix = a * cosP + c * sinP;
const iy = b * cosP + d * sinP;
const jx = a * sinP - c * cosP;
const jy = b * sinP - d * cosP;
const sizePct = (typeof t.size === 'number' ? t.size : 100) / 100;
const res = costume.bitmapResolution || 1;
const s = sizePct / res;
if (!(s > 0)) return false;
const cw = (costume.size && costume.size[0]) || 0;
const ch = (costume.size && costume.size[1]) || 0;
if (!(cw > 0) || !(ch > 0)) return false;
const rcX = (typeof costume.rotationCenterX === 'number') ? costume.rotationCenterX : cw / 2;
const rcY = (typeof costume.rotationCenterY === 'number') ? costume.rotationCenterY : ch / 2;
let alpha = Math.min(1, absorb);
const ghost = (t.effects && typeof t.effects.ghost === 'number') ? t.effects.ghost : 0;
alpha *= Math.max(0, 1 - ghost / 100);
if (!(alpha > 0.01)) return false;
const tx = (typeof t.x === 'number') ? t.x : 0;
const ty = (typeof t.y === 'number') ? t.y : 0;
const px = a * tx + c * ty + e;
const py = b * tx + d * ty + f;
ctx.save();
ctx.globalAlpha = alpha;
ctx.setTransform(ix * s * mirror, iy * s * mirror, jx * s, jy * s, px, py);
try {
ctx.drawImage(img, -rcX, -rcY, cw, ch);
} catch (err) {
ctx.restore();
return false;
}
ctx.restore();
return true;
}
_buildMask(w, h) {
if (this._maskBitmap) { try { this._maskBitmap.close(); } catch (e) {} this._maskBitmap = null; }
this._maskSpriteCount = 0;
if (!this.spriteShadows || !this.shadows) return 0;
if (typeof OffscreenCanvas === 'undefined') return 0;
const mw = Math.max(1, Math.round(w));
const mh = Math.max(1, Math.round(h));
let canvas = this._maskCanvas;
if (!canvas || canvas.width !== mw || canvas.height !== mh) {
canvas = new OffscreenCanvas(mw, mh);
this._maskCanvas = canvas;
}
const mctx = canvas.getContext('2d');
mctx.setTransform(1, 0, 0, 1, 0, 0);
mctx.globalAlpha = 1;
mctx.globalCompositeOperation = 'source-over';
mctx.clearRect(0, 0, mw, mh);
const cam = this._cameraParams();
const targets = Scratch.vm.runtime.targets || [];
let count = 0;
for (let i = 0; i < targets.length && count < 16; i++) {
const t = targets[i];
if (!t || t.isStage || t.visible === false) continue;
const absorb = this._absorbFor(t);
if (!(absorb > 0.01)) continue;
const costume = this._costumeOf(t);
if (!costume) continue;
const img = this._costumeImage(costume);
if (img) {
if (this._drawCostumeToMask(mctx, t, costume, img, absorb, mw, mh, cam)) count++;
} else if (this._imageFailed(costume)) {
if (this._drawExtracted(mctx, t, absorb, mw, mh)) count++;
}
}
mctx.setTransform(1, 0, 0, 1, 0, 0);
mctx.globalAlpha = 1;
this._maskSpriteCount = count;
if (!count) return 0;
try {
this._maskBitmap = canvas.transferToImageBitmap();
} catch (e) {
this._maskBitmap = null;
}
return count;
}
_drawExtracted(ctx, t, absorb, w, h) {
if (t.drawableID === null || t.drawableID === undefined) return false;
const renderer = Scratch.renderer;
if (!renderer || typeof renderer.extractDrawableScreenSpace !== 'function') return false;
const glCanvas = renderer.canvas;
if (!glCanvas || !glCanvas.offsetWidth || !glCanvas.offsetHeight) return false;
let ex = null;
try { ex = renderer.extractDrawableScreenSpace(t.drawableID); } catch (e) { ex = null; }
if (!ex) return false;
const idata = ex.imageData || ex.data;
if (!idata || !idata.width || !idata.height) return false;
if (!this._maskTmp) this._maskTmp = new OffscreenCanvas(1, 1);
const tmp = this._maskTmp;
if (tmp.width !== idata.width || tmp.height !== idata.height) {
tmp.width = idata.width;
tmp.height = idata.height;
}
try {
tmp.getContext('2d').putImageData(idata, 0, 0);
const scaleX = w / glCanvas.offsetWidth;
const scaleY = h / glCanvas.offsetHeight;
ctx.save();
ctx.globalAlpha = Math.min(1, absorb);
ctx.setTransform(1, 0, 0, 1, 0, 0);
ctx.drawImage(tmp, ex.x * scaleX, ex.y * scaleY, ex.width * scaleX, ex.height * scaleY);
ctx.restore();
return true;
} catch (e) {
return false;
}
}
setLayerMode(args) {
const on = Scratch.Cast.toString(args.STATE) === 'on';
this.layerMode = on ? 'light' : 'mask';
this._freeBitmaps();
this._markDirty();
}
setSpriteShadows(args) {
this.spriteShadows = Scratch.Cast.toString(args.STATE) === 'on';
if (!this.spriteShadows) {
if (this._maskBitmap) { try { this._maskBitmap.close(); } catch (e) {} this._maskBitmap = null; }
}
this._markDirty();
}
setSelfLit(args) {
this.selfLit = Scratch.Cast.toString(args.MODE) !== 'rim';
this._markDirty();
}
setAbsorbDensity(args) {
this.absorbDensity = Math.max(0.02, Math.min(1, Scratch.Cast.toNumber(args.VALUE)));
this._markDirty();
}
setSpriteAbsorb(args) {
const mode = Scratch.Cast.toString(args.MODE);
this.spriteAbsorb = (mode === 'pass') ? 0 : (mode === 'half' ? 0.45 : 1);
this._markDirty();
}
setSpriteAbsorbFor(args, util) {
const mode = Scratch.Cast.toString(args.MODE);
const v = (mode === 'pass') ? 0 : (mode === 'half' ? 0.45 : 1);
let name = Scratch.Cast.toString(args.SPRITE);
if (name === '_myself_') {
const t = util && util.target;
name = (t && t.sprite && t.sprite.name) ? t.sprite.name : '';
}
if (!name) return;
this.absorbBySprite[name] = v;
this._markDirty();
}
getMaskSpriteCount() {
return this._maskSpriteCount || 0;
}
setShadowSteps(args) {
this.shadowSteps = Math.max(4, Math.min(32, Math.round(Scratch.Cast.toNumber(args.VALUE))));
this._markDirty();
}
settingSetShadowOpacity(args) {
this.shadowOpacity = Math.max(0, Math.min(1, Scratch.Cast.toNumber(args.OPACITY)));
this._saveRenderSettings();
this._markDirty();
}
settingSetBgOpacity(args) {
this.bgOpacity = Math.max(0, Math.min(1, Scratch.Cast.toNumber(args.OPACITY)));
this._saveRenderSettings();
this._markDirty();
}
settingSetAmbient(args) {
const c = toHexColor(args.COLOR);
if (!c) return;
this.ambient = c;
this._ambientRGB = this.hexToRgb(c);
this._saveRenderSettings();
this._markDirty();
}
settingSetBloomAmount(args) {
this.bloomAmount = Math.max(0, Scratch.Cast.toNumber(args.VALUE));
this._saveRenderSettings();
this._markDirty();
}
settingSetBloomRadius(args) {
this.bloomRadius = Math.max(0, Math.min(1, Scratch.Cast.toNumber(args.VALUE)));
this._saveRenderSettings();
this._markDirty();
}
settingSetBloomThreshold(args) {
this.bloomThreshold = Math.max(0, Math.min(1, Scratch.Cast.toNumber(args.VALUE)));
this._saveRenderSettings();
this._markDirty();
}
settingSetPixelated(args) {
this.pixelated = (Scratch.Cast.toString(args.STATE) === 'on');
this._saveRenderSettings();
this._syncCanvasPosition();
this._markDirty();
}
settingSetPixelSize(args) {
this.pixelSize = Math.max(1, Math.round(Scratch.Cast.toNumber(args.SIZE)));
this._saveRenderSettings();
this._syncCanvasPosition();
this._markDirty();
}
settingSetContrast(args) {
this.contrast = Math.max(0, Scratch.Cast.toNumber(args.VALUE));
this._saveRenderSettings();
this._markDirty();
}
settingSetColorTemp(args) {
this.colorTemp = Math.max(-1, Math.min(1, Scratch.Cast.toNumber(args.VALUE)));
this._saveRenderSettings();
this._markDirty();
}
settingSetResetLightsOnStart(args) {
this.resetLightsOnStart = (Scratch.Cast.toString(args.STATE) === 'on');
this._saveRenderSettings();
}
settingResetAll() {
this.shadowOpacity = RENDER_DEFAULTS.shadowOpacity;
this.exposure = RENDER_DEFAULTS.exposure;
this.vignette = RENDER_DEFAULTS.vignette;
this.shadowSoft = RENDER_DEFAULTS.shadowSoft;
this.bgOpacity = RENDER_DEFAULTS.bgOpacity;
this.ambient = RENDER_DEFAULTS.ambient;
this._ambientRGB = this.hexToRgb(RENDER_DEFAULTS.ambient);
this.bloomAmount = RENDER_DEFAULTS.bloomAmount;
this.bloomRadius = RENDER_DEFAULTS.bloomRadius;
this.bloomThreshold = RENDER_DEFAULTS.bloomThreshold;
this.pixelated = RENDER_DEFAULTS.pixelated;
this.pixelSize = RENDER_DEFAULTS.pixelSize;
this.contrast = RENDER_DEFAULTS.contrast;
this.colorTemp = RENDER_DEFAULTS.colorTemp;
this.resetLightsOnStart = RENDER_DEFAULTS.resetLightsOnStart;
this.cameraFollow = RENDER_DEFAULTS.cameraFollow;
this.cameraFollowName = RENDER_DEFAULTS.cameraFollowName;
this.renderThread = RENDER_DEFAULTS.renderThread;
this._switchRenderThread(this.renderThread);
this._saveRenderSettings();
this._markDirty();
}
settingGet(args) {
const key = Scratch.Cast.toString(args.SETTING);
switch (key) {
case 'shadowOpacity':
return this.shadowOpacity;
case 'bgOpacity':
return this.bgOpacity;
case 'ambient':
return this.ambient;
case 'bloomAmount':
return this.bloomAmount;
case 'bloomRadius':
return this.bloomRadius;
case 'bloomThreshold':
return this.bloomThreshold;
case 'pixelated':
return this.pixelated ? 'on' : 'off';
case 'pixelSize':
return this.pixelSize;
case 'contrast':
return this.contrast;
case 'colorTemp':
return this.colorTemp;
case 'resetLightsOnStart':
return this.resetLightsOnStart ? 'on' : 'off';
case 'renderThread':
return this.renderThread;
case 'cameraFollow':
return this.cameraFollow ? 'on' : 'off';
case 'cameraFollowName':
return this.cameraFollowName;
case 'exposure':
return this.exposure;
case 'vignette':
return this.vignette;
case 'shadowSoft':
return this.shadowSoft;
case 'shadows':
return this.shadows ? 'on' : 'off';
case 'autoOccluders':
return this.autoOccluders ? 'on' : 'off';
case 'layerMode':
return this._layered() ? 'light' : 'mask';
case 'spriteShadows':
return this.spriteShadows ? 'on' : 'off';
case 'shadowSteps':
return this.shadowSteps;
case 'selfLit':
return this.selfLit ? 'surface' : 'rim';
case 'absorbDensity':
return this.absorbDensity;
case 'spriteAbsorb':
return this.spriteAbsorb >= 0.9 ? 'block' : (this.spriteAbsorb > 0.01 ? 'half' : 'pass');
default:
return '';
}
}
setRenderThread(args) {
const t = Scratch.Cast.toString(args.THREAD);
if (t !== 'worker' && t !== 'main') return;
if (this.renderThread === t) return;
this.renderThread = t;
this._switchRenderThread(t);
this._saveRenderSettings();
}
getInfo() {
return {
id: 'ASKET-LightingPPlus',
name: '光照 Lighting',
color1: '#4a5568',
color2: '#2d3748',
blocks: [{
opcode: 'openRenderSettings',
blockType: Scratch.BlockType.BUTTON,
hideFromPalette: false,
text: '渲染设置 / Render Settings'
},
{
blockType: Scratch.BlockType.LABEL,
text: '引擎 / Engine'
},
{
opcode: 'glSupported',
blockType: Scratch.BlockType.BOOLEAN,
text: '浏览器支持光照引擎吗？ / browser supports lighting engine?'
},
{
opcode: 'renderMode',
blockType: Scratch.BlockType.REPORTER,
text: '渲染模式 / render mode'
},
{
opcode: 'toggleLight',
blockType: Scratch.BlockType.COMMAND,
text: '[STATE] 光照引擎 / light engine',
arguments: {
STATE: {
type: Scratch.ArgumentType.STRING,
menu: 'stateMenu'
}
}
},
{
opcode: 'setSpriteExcluded',
blockType: Scratch.BlockType.COMMAND,
text: '设置 [SPRITE] 为 [STATE]（光照） / set [SPRITE] as [STATE] from lighting',
arguments: {
SPRITE: {
type: Scratch.ArgumentType.STRING,
menu: 'spriteMenu'
},
STATE: {
type: Scratch.ArgumentType.STRING,
menu: 'excludeMenu'
}
}
},
{
opcode: 'isSpriteExcluded',
blockType: Scratch.BlockType.BOOLEAN,
text: '[SPRITE] 是否被排除在光照之外？ / is [SPRITE] excluded from lighting?',
arguments: {
SPRITE: {
type: Scratch.ArgumentType.STRING,
menu: 'spriteMenu'
}
}
},
{
opcode: 'spriteTouchingLight',
blockType: Scratch.BlockType.BOOLEAN,
hideFromPalette: true,
text: '[SPRITE] 碰到光源 [LIGHT]？ / [SPRITE] touching light [LIGHT]?',
arguments: {
SPRITE: {
type: Scratch.ArgumentType.STRING,
menu: 'spriteMenu'
},
LIGHT: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
}
}
},
{
opcode: 'spriteTouchingLightSensitivity',
blockType: Scratch.BlockType.BOOLEAN,
text: '[SPRITE] 碰到光源 [LIGHT]（灵敏度 [SENSITIVITY]%）？ / [SPRITE] touching light [LIGHT] sensitivity [SENSITIVITY]%?',
arguments: {
SPRITE: {
type: Scratch.ArgumentType.STRING,
menu: 'spriteMenu'
},
LIGHT: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
SENSITIVITY: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 100
}
}
},
'---',
{
blockType: Scratch.BlockType.LABEL,
text: '需要「舞台摄像机」扩展： / Stage Camera extension required:'
},
{
opcode: 'setCameraFollow',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: !isPenguinMod,
text: '设置摄像机跟随 [STATE] / set camera follow [STATE]',
arguments: {
STATE: {
type: Scratch.ArgumentType.STRING,
menu: 'onOffMenu'
}
}
},
{
opcode: 'setCameraFollowName',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: !isPenguinMod,
text: '设置摄像机跟随 [NAME] / set camera to follow [NAME]',
arguments: {
NAME: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'default'
}
}
},
'---',
{
opcode: 'setLightCameraFollow',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: !isPenguinMod,
text: '设置光源 [ID] 摄像机跟随 [STATE] / set light [ID] camera follow [STATE]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
STATE: {
type: Scratch.ArgumentType.STRING,
menu: 'lightCameraFollowMenu'
}
}
},
{
opcode: 'setLightCameraName',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: !isPenguinMod,
text: '设置光源 [ID] 跟随摄像机 [NAME] / set light [ID] to follow camera [NAME]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
NAME: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'default'
}
}
},
{
opcode: 'getLightCameraFollow',
blockType: Scratch.BlockType.REPORTER,
hideFromPalette: !isPenguinMod,
text: '光源 [ID] 摄像机跟随 / light [ID] camera follow',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
}
}
},
'---',
'---',
{
blockType: Scratch.BlockType.LABEL,
text: '环境光与阴影 / Ambient & Shadow'
},
{
opcode: 'setAmbient',
blockType: Scratch.BlockType.COMMAND,
text: '设置环境光为 [COLOR] / set ambient light to [COLOR]',
arguments: {
COLOR: {
type: Scratch.ArgumentType.COLOR,
defaultValue: '#333333'
}
}
},
{
opcode: 'setShadowOpacity',
blockType: Scratch.BlockType.COMMAND,
text: '设置遮罩不透明度为 [OPACITY]% / set overlay opacity to [OPACITY]%',
arguments: {
OPACITY: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 85
}
}
},
{
opcode: 'setBgOpacity',
blockType: Scratch.BlockType.COMMAND,
text: '设置背景不透明度为 [OPACITY]% / set background opacity to [OPACITY]%',
arguments: {
OPACITY: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 100
}
}
},
'---',
{
blockType: Scratch.BlockType.LABEL,
text: '创建光源 / Create Lights'
},
{
opcode: 'createPointLight',
blockType: Scratch.BlockType.COMMAND,
text: '创建点光源 [ID]（create point light）x: [X] y: [Y] 半径 radius: [RADIUS] 颜色 color: [COLOR]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'point1'
},
X: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
Y: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
RADIUS: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 150
},
COLOR: {
type: Scratch.ArgumentType.COLOR,
defaultValue: '#ffffff'
}
}
},
{
opcode: 'createSpotLight',
blockType: Scratch.BlockType.COMMAND,
text: '创建聚光灯 [ID]（create spot light）x: [X] y: [Y] 方向 direction: [DIRECTION] 角度 angle: [ANGLE]\u00b0 半径 radius: [RADIUS] 颜色 color: [COLOR] 柔和度 softness: [SOFTNESS]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'spot1'
},
X: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
Y: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 100
},
DIRECTION: {
type: Scratch.ArgumentType.ANGLE,
defaultValue: 180
},
ANGLE: {
type: Scratch.ArgumentType.ANGLE,
defaultValue: 40
},
RADIUS: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 200
},
COLOR: {
type: Scratch.ArgumentType.COLOR,
defaultValue: '#ffffff'
},
SOFTNESS: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 10
}
}
},
{
opcode: 'createAreaLight',
blockType: Scratch.BlockType.COMMAND,
text: '创建区域光 [ID]（create area light）x: [X] y: [Y] 宽度 width: [WIDTH] 高度 height: [HEIGHT] 颜色 color: [COLOR] 柔和度 softness: [SOFTNESS]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'area1'
},
X: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
Y: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
WIDTH: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 100
},
HEIGHT: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 60
},
COLOR: {
type: Scratch.ArgumentType.COLOR,
defaultValue: '#ffffff'
},
SOFTNESS: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 40
}
}
},
'---',
{
blockType: Scratch.BlockType.LABEL,
text: '灯光种类 / Light Kinds'
},
{
opcode: 'createLightKind',
blockType: Scratch.BlockType.COMMAND,
text: '创建 [KIND] 光源 [ID] 在 x: [X] y: [Y] 半径 radius(0=自动): [RADIUS] 颜色 color(白=预设): [COLOR] / create [KIND] light [ID] at x: [X] y: [Y] radius(0=auto): [RADIUS] color(white=preset): [COLOR]',
arguments: {
KIND: {
type: Scratch.ArgumentType.STRING,
menu: 'kindMenu',
defaultValue: 'torch'
},
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
X: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
Y: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
RADIUS: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
COLOR: {
type: Scratch.ArgumentType.COLOR,
defaultValue: '#ffffff'
}
}
},
{
opcode: 'setLightKind',
blockType: Scratch.BlockType.COMMAND,
text: '设置光源 [ID] 的种类为 [KIND] / set light [ID] kind to [KIND]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
KIND: {
type: Scratch.ArgumentType.STRING,
menu: 'kindMenu',
defaultValue: 'torch'
}
}
},
{
opcode: 'kindHelp',
blockType: Scratch.BlockType.BUTTON,
text: '灯种说明 / what are the kinds?'
},
'---',
{
blockType: Scratch.BlockType.LABEL,
text: '修改光源 / Modify Lights'
},
{
opcode: 'allLightsHint',
blockType: Scratch.BlockType.BUTTON,
text: '用「ALL」作为光源 ID / Using "ALL" as light ID'
},
{
opcode: 'setLightProp',
blockType: Scratch.BlockType.COMMAND,
text: '设置光源 [ID] 的 [PROP] 为 [VAL] / set [PROP] of light [ID] to [VAL]',
arguments: {
PROP: {
type: Scratch.ArgumentType.STRING,
menu: 'propMenu'
},
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
VAL: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
}
}
},
{
opcode: 'changeLightProp',
blockType: Scratch.BlockType.COMMAND,
text: '将光源 [ID] 的 [PROP] 增加 [VAL] / change [PROP] of light [ID] by [VAL]',
arguments: {
PROP: {
type: Scratch.ArgumentType.STRING,
menu: 'propMenu'
},
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
VAL: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 10
}
}
},
{
opcode: 'setLightXY',
blockType: Scratch.BlockType.COMMAND,
text: '设置光源 [ID] 位置 x: [X] y: [Y] / set light [ID] x: [X] y: [Y]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
X: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
},
Y: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0
}
}
},
{
opcode: 'setLightColor',
blockType: Scratch.BlockType.COMMAND,
text: '设置光源 [ID] 颜色为 [COLOR] / set light [ID] color to [COLOR]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
COLOR: {
type: Scratch.ArgumentType.COLOR,
defaultValue: '#ff0000'
}
}
},
{
blockType: Scratch.BlockType.LABEL,
text: '读取光源 / Read Lights'
},
{
opcode: 'getLightIds',
blockType: Scratch.BlockType.REPORTER,
text: '所有光源 ID / all light IDs'
},
{
opcode: 'getLightProp',
blockType: Scratch.BlockType.REPORTER,
text: '光源 [ID] 的 [PROP] / light [ID] [PROP]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
},
PROP: {
type: Scratch.ArgumentType.STRING,
menu: 'propMenuFull'
}
}
},
{
opcode: 'lightExists',
blockType: Scratch.BlockType.BOOLEAN,
text: '光源 [ID] 存在？ / light [ID] exists?',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
}
}
},
'---',
{
blockType: Scratch.BlockType.LABEL,
text: '管理 / Manage'
},
{
opcode: 'deleteLight',
blockType: Scratch.BlockType.COMMAND,
text: '删除光源 [ID] / delete light [ID]',
arguments: {
ID: {
type: Scratch.ArgumentType.STRING,
defaultValue: 'light1'
}
}
},
{
opcode: 'clearLights',
blockType: Scratch.BlockType.COMMAND,
text: '清除所有光源 / clear all lights'
},
'---',
{
blockType: Scratch.BlockType.LABEL,
text: '阴影与遮挡 / Shadows'
},
{
opcode: 'setShadows',
blockType: Scratch.BlockType.COMMAND,
text: '投下阴影 [STATE] / cast shadows [STATE]',
arguments: {
STATE: { type: Scratch.ArgumentType.STRING, menu: 'onOffMenu', defaultValue: 'on' }
}
},
{
opcode: 'setLayerMode',
blockType: Scratch.BlockType.COMMAND,
text: '分层光照 [STATE] / layered lighting [STATE]',
arguments: {
STATE: { type: Scratch.ArgumentType.STRING, menu: 'onOffMenu', defaultValue: 'on' }
}
},
{
opcode: 'setSpriteShadows',
blockType: Scratch.BlockType.COMMAND,
text: '让角色遮挡光（轮廓阴影）[STATE] / let sprites block light [STATE]',
arguments: {
STATE: { type: Scratch.ArgumentType.STRING, menu: 'onOffMenu', defaultValue: 'on' }
}
},
{
opcode: 'setSelfLit',
blockType: Scratch.BlockType.COMMAND,
text: '角色受光方式 [MODE] / sprite lighting [MODE]',
arguments: {
MODE: { type: Scratch.ArgumentType.STRING, menu: 'selfLitMenu', defaultValue: 'surface' }
}
},
{
opcode: 'setAbsorbDensity',
blockType: Scratch.BlockType.COMMAND,
text: '光穿过角色时的衰减 [VALUE] / light absorption [VALUE]',
arguments: {
VALUE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0.8 }
}
},
{
opcode: 'setSpriteAbsorb',
blockType: Scratch.BlockType.COMMAND,
text: '角色遮光方式 [MODE] / sprite blocks light [MODE]',
arguments: {
MODE: { type: Scratch.ArgumentType.STRING, menu: 'absorbMenu', defaultValue: 'block' }
}
},
{
opcode: 'setSpriteAbsorbFor',
blockType: Scratch.BlockType.COMMAND,
text: '设置角色 [SPRITE] 的遮光方式为 [MODE] / set [SPRITE] blocking to [MODE]',
arguments: {
SPRITE: { type: Scratch.ArgumentType.STRING, menu: 'spriteMenu' },
MODE: { type: Scratch.ArgumentType.STRING, menu: 'absorbMenu', defaultValue: 'block' }
}
},
{
opcode: 'getMaskSpriteCount',
blockType: Scratch.BlockType.REPORTER,
text: '轮廓遮罩里的角色数 / sprites in shadow mask'
},
{
opcode: 'setShadowSteps',
blockType: Scratch.BlockType.COMMAND,
text: '轮廓阴影采样数 [VALUE] / shadow ray steps [VALUE]',
arguments: {
VALUE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 12 }
}
},
{
opcode: 'setAutoOccluders',
blockType: Scratch.BlockType.COMMAND,
text: '自动用角色包围盒当遮挡体 [STATE] / auto occluders from sprites [STATE]',
arguments: {
STATE: { type: Scratch.ArgumentType.STRING, menu: 'onOffMenu', defaultValue: 'off' }
}
},
{
opcode: 'addOccluder',
blockType: Scratch.BlockType.COMMAND,
text: '添加遮挡体 [ID] 在 x: [X] y: [Y] 宽: [W] 高: [H] / add occluder [ID] at x: [X] y: [Y] w: [W] h: [H]',
arguments: {
ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'wall1' },
X: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
Y: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
W: { type: Scratch.ArgumentType.NUMBER, defaultValue: 100 },
H: { type: Scratch.ArgumentType.NUMBER, defaultValue: 40 }
}
},
{
opcode: 'removeOccluder',
blockType: Scratch.BlockType.COMMAND,
text: '删除遮挡体 [ID] / remove occluder [ID]',
arguments: {
ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'wall1' }
}
},
{
opcode: 'clearOccluders',
blockType: Scratch.BlockType.COMMAND,
text: '清空所有遮挡体 / clear occluders'
},
{
opcode: 'setShadowSoft',
blockType: Scratch.BlockType.COMMAND,
text: '设置阴影柔和度为 [VALUE] / set shadow softness to [VALUE]',
arguments: {
VALUE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0.02 }
}
},
{
opcode: 'followLight',
blockType: Scratch.BlockType.COMMAND,
text: '让光源 [ID] 跟随角色 [SPRITE] [STATE] / make light [ID] follow [SPRITE] [STATE]',
arguments: {
ID: { type: Scratch.ArgumentType.STRING, defaultValue: 'light1' },
SPRITE: { type: Scratch.ArgumentType.STRING, menu: 'spriteMenu' },
STATE: { type: Scratch.ArgumentType.STRING, menu: 'onOffMenu', defaultValue: 'on' }
}
},
'---',
{
blockType: Scratch.BlockType.LABEL,
text: '渲染设置 / Render Settings'
},
{
opcode: 'settingSetShadowOpacity',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置遮罩不透明度为 [OPACITY] / set overlay opacity to [OPACITY]',
arguments: {
OPACITY: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0.85
}
}
},
{
opcode: 'settingSetBgOpacity',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置背景不透明度为 [OPACITY] / set background opacity to [OPACITY]',
arguments: {
OPACITY: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 1.0
}
}
},
{
opcode: 'settingSetAmbient',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置环境光颜色为 [COLOR] / set ambient color to [COLOR]',
arguments: {
COLOR: {
type: Scratch.ArgumentType.COLOR,
defaultValue: '#333333'
}
}
},
{
opcode: 'applyStyle',
blockType: Scratch.BlockType.COMMAND,
text: '应用画面风格 [STYLE] / apply look [STYLE]',
arguments: {
STYLE: { type: Scratch.ArgumentType.STRING, menu: 'styleMenu', defaultValue: 'night' }
}
},
{
opcode: 'setExposure',
blockType: Scratch.BlockType.COMMAND,
text: '设置画面曝光为 [VALUE] / set exposure to [VALUE]',
arguments: {
VALUE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 }
}
},
{
opcode: 'setVignette',
blockType: Scratch.BlockType.COMMAND,
text: '设置画面暗角为 [VALUE] / set vignette to [VALUE]',
arguments: {
VALUE: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0.3 }
}
},
...(isTurboWarp ? [{
blockType: Scratch.BlockType.LABEL,
text: '泛光 / Bloom'
}] : []),
{
opcode: 'settingSetBloomAmount',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置泛光强度为 [VALUE] / set bloom amount to [VALUE]',
arguments: {
VALUE: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 1.0
}
}
},
{
opcode: 'settingSetBloomRadius',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置泛光半径为 [VALUE] / set bloom radius to [VALUE]',
arguments: {
VALUE: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0.32
}
}
},
{
opcode: 'settingSetBloomThreshold',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置泛光阈值为 [VALUE] / set bloom threshold to [VALUE]',
arguments: {
VALUE: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0.0
}
}
},
...(isTurboWarp ? [{
blockType: Scratch.BlockType.LABEL,
text: '像素化 / Pixelation'
}] : []),
{
opcode: 'settingSetPixelated',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '像素化渲染 [STATE] / turn pixelated rendering [STATE]',
arguments: {
STATE: {
type: Scratch.ArgumentType.STRING,
menu: 'onOffMenu'
}
}
},
{
opcode: 'settingSetPixelSize',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置像素大小为 [SIZE] / set pixel size to [SIZE]',
arguments: {
SIZE: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 4
}
}
},
...(isTurboWarp ? [{
blockType: Scratch.BlockType.LABEL,
text: '后期处理 / Post Processing'
}] : []),
{
opcode: 'settingSetContrast',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置对比度为 [VALUE] / set contrast to [VALUE]',
arguments: {
VALUE: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 1.0
}
}
},
{
opcode: 'settingSetColorTemp',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '设置色温为 [VALUE] / set color temperature to [VALUE]',
arguments: {
VALUE: {
type: Scratch.ArgumentType.NUMBER,
defaultValue: 0.0
}
}
},
{
opcode: 'settingSetResetLightsOnStart',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '项目开始时重置光源 [STATE] / set reset lights on project start [STATE]',
arguments: {
STATE: {
type: Scratch.ArgumentType.STRING,
menu: 'onOffMenu'
}
}
},
{
opcode: 'setRenderThread',
blockType: Scratch.BlockType.COMMAND,
text: '设置渲染线程为 [THREAD] / set render thread to [THREAD]',
arguments: {
THREAD: {
type: Scratch.ArgumentType.STRING,
menu: 'renderThreadMenu'
}
}
},
'---',
{
opcode: 'settingGet',
blockType: Scratch.BlockType.REPORTER,
hideFromPalette: false,
text: '获取设置 [SETTING] / get setting [SETTING]',
arguments: {
SETTING: {
type: Scratch.ArgumentType.STRING,
menu: 'settingMenu'
}
}
},
{
opcode: 'settingResetAll',
blockType: Scratch.BlockType.COMMAND,
hideFromPalette: false,
text: '重置所有渲染设置为默认值 / reset all render settings to defaults'
},
{
blockType: Scratch.BlockType.LABEL,
text: '工作调度 / Workflow'
},
{
opcode: 'bindSelfLight',
blockType: Scratch.BlockType.COMMAND,
text: '把当前角色设为 [KIND] 光源 半径 [RADIUS] 强度 [INTENSITY] / make current sprite a [KIND] light r: [RADIUS] i: [INTENSITY]',
arguments: {
KIND: { type: Scratch.ArgumentType.STRING, menu: 'kindMenu', defaultValue: 'torch' },
RADIUS: { type: Scratch.ArgumentType.NUMBER, defaultValue: 150 },
INTENSITY: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 }
}
},
{
opcode: 'unbindSelfLight',
blockType: Scratch.BlockType.COMMAND,
text: '清除当前角色的光源 / remove current sprite light'
},
{
opcode: 'brightnessAtSprite',
blockType: Scratch.BlockType.REPORTER,
text: '[SPRITE] 所在位置的亮度 / brightness at [SPRITE] (0-100)',
arguments: {
SPRITE: { type: Scratch.ArgumentType.STRING, menu: 'spriteMenu' }
}
},
{
opcode: 'isLit',
blockType: Scratch.BlockType.BOOLEAN,
text: '[SPRITE] 是否在光照中 阈值 [THRESHOLD] / is [SPRITE] lit above [THRESHOLD]',
arguments: {
SPRITE: { type: Scratch.ArgumentType.STRING, menu: 'spriteMenu' },
THRESHOLD: { type: Scratch.ArgumentType.NUMBER, defaultValue: 30 }
}
},
{
opcode: 'transitionStyle',
blockType: Scratch.BlockType.COMMAND,
text: '在 [SECS] 秒内平滑切换画面风格到 [STYLE] / tween look to [STYLE] in [SECS]s',
arguments: {
SECS: { type: Scratch.ArgumentType.NUMBER, defaultValue: 2 },
STYLE: { type: Scratch.ArgumentType.STRING, menu: 'styleMenu', defaultValue: 'night' }
}
},
],
menus: {
stateMenu: {
acceptReporters: false,
items: [
{ text: '显示 / show', value: 'show' },
{ text: '隐藏 / hide', value: 'hide' }
]
},
excludeMenu: {
acceptReporters: false,
items: [
{ text: '排除 / excluded', value: 'excluded' },
{ text: '包含 / included', value: 'included' }
]
},
spriteMenu: {
acceptReporters: true,
items: '_getSpriteMenuItems'
},
propMenu: {
acceptReporters: false,
items: [
{ text: 'x 坐标 / x', value: 'x' },
{ text: 'y 坐标 / y', value: 'y' },
{ text: '半径 / radius', value: 'radius' },
{ text: '宽度 / width', value: 'width' },
{ text: '高度 / height', value: 'height' },
{ text: '方向 / direction', value: 'direction' },
{ text: '角度 / arc', value: 'arc' },
{ text: '柔和度 / softness', value: 'softness' },
{ text: '强度 / intensity', value: 'intensity' }
]
},
propMenuFull: {
acceptReporters: false,
items: [
{ text: 'x 坐标 / x', value: 'x' },
{ text: 'y 坐标 / y', value: 'y' },
{ text: '半径 / radius', value: 'radius' },
{ text: '宽度 / width', value: 'width' },
{ text: '高度 / height', value: 'height' },
{ text: '方向 / direction', value: 'direction' },
{ text: '角度 / arc', value: 'arc' },
{ text: '柔和度 / softness', value: 'softness' },
{ text: '强度 / intensity', value: 'intensity' },
{ text: '颜色 / color', value: 'color' },
{ text: '类型 / type', value: 'type' }
]
},
onOffMenu: {
acceptReporters: false,
items: [
{ text: '开 / on', value: 'on' },
{ text: '关 / off', value: 'off' }
]
},
selfLitMenu: {
acceptReporters: false,
items: [
{ text: '表面受光 / surface', value: 'surface' },
{ text: '只出轮廓 / rim', value: 'rim' }
]
},
absorbMenu: {
acceptReporters: false,
items: [
{ text: '阻挡 / block', value: 'block' },
{ text: '半透 / half', value: 'half' },
{ text: '穿透 / pass', value: 'pass' }
]
},
styleMenu: {
acceptReporters: false,
items: [
{ text: '原样 / plain', value: 'plain' },
{ text: '晴天 / sunny', value: 'sunny' },
{ text: '黄昏 / dusk', value: 'dusk' },
{ text: '月夜 / night', value: 'night' },
{ text: '洞穴 / cave', value: 'cave' },
{ text: '霓虹 / neon', value: 'neon' },
{ text: '地牢 / dungeon', value: 'dungeon' },
{ text: '电影 / cinematic', value: 'cinematic' }
]
},
kindMenu: {
acceptReporters: false,
items: [
{ text: '点光 / point', value: 'point' },
{ text: '聚光 / spot', value: 'spot' },
{ text: '面光 / area', value: 'area' },
{ text: '火把 / torch', value: 'torch' },
{ text: '烛光 / candle', value: 'candle' },
{ text: '篝火 / campfire', value: 'campfire' },
{ text: '灯笼 / lantern', value: 'lantern' },
{ text: '窗光 / window', value: 'window' },
{ text: '霓虹 / neon', value: 'neon' },
{ text: '魔法 / magic', value: 'magic' },
{ text: '萤火 / firefly', value: 'firefly' },
{ text: '手电 / flashlight', value: 'flashlight' },
{ text: '舞台灯 / stage', value: 'stage' }
]
},
lightCameraFollowMenu: {
acceptReporters: false,
items: [
{ text: '全局 / global', value: 'global' },
{ text: '无 / none', value: 'none' },
{ text: '自定义 / custom', value: 'custom' }
]
},
settingMenu: {
acceptReporters: false,
items: [
{ text: '遮罩不透明度 / shadowOpacity', value: 'shadowOpacity' },
{ text: '背景不透明度 / bgOpacity', value: 'bgOpacity' },
{ text: '环境光颜色 / ambient', value: 'ambient' },
{ text: '泛光强度 / bloomAmount', value: 'bloomAmount' },
{ text: '泛光半径 / bloomRadius', value: 'bloomRadius' },
{ text: '泛光阈值 / bloomThreshold', value: 'bloomThreshold' },
{ text: '像素化 / pixelated', value: 'pixelated' },
{ text: '像素大小 / pixelSize', value: 'pixelSize' },
{ text: '对比度 / contrast', value: 'contrast' },
{ text: '色温 / colorTemp', value: 'colorTemp' },
{ text: '开始时重置光源 / resetLightsOnStart', value: 'resetLightsOnStart' },
{ text: '渲染线程 / renderThread', value: 'renderThread' },
{ text: '摄像机跟随 / cameraFollow', value: 'cameraFollow' },
{ text: '摄像机名称 / cameraFollowName', value: 'cameraFollowName' }
]
},
renderThreadMenu: {
acceptReporters: false,
items: [
{ text: 'Worker 线程 / worker', value: 'worker' },
{ text: '主线程 / main', value: 'main' }
]
},
}
};
}
glSupported() {
return this._mode !== 'none';
}
renderMode() {
return this._mode;
}
setAmbient(args) {
const c = toHexColor(args.COLOR);
if (!c) return;
this.ambient = c;
this._ambientRGB = this.hexToRgb(c);
this._markDirty();
}
setShadowOpacity(args) {
this.shadowOpacity = Math.max(0, Math.min(100, Scratch.Cast.toNumber(args.OPACITY))) / 100;
this._markDirty();
}
setBgOpacity(args) {
this.bgOpacity = Math.max(0, Math.min(100, Scratch.Cast.toNumber(args.OPACITY))) / 100;
this._markDirty();
}
_cacheRGB(li, hex) {
[li.cr, li.cg, li.cb] = this.hexToRgb(hex || '#ffffff');
}
createPointLight(args) {
const id = Scratch.Cast.toString(args.ID);
if (id === 'ALL' || id === '__proto__' || id === 'constructor' || id === 'prototype') return;
const li = {
type: 'point',
ltype: 0,
x: +args.X,
y: +args.Y,
color: toHexColor(args.COLOR) || '#ffffff',
radius: +args.RADIUS,
width: 0,
height: 0,
direction: 0,
arc: 360,
softness: 0
};
this._cacheRGB(li, li.color);
this.lights[id] = li;
this._markDirty();
}
createSpotLight(args) {
const id = Scratch.Cast.toString(args.ID);
if (id === 'ALL' || id === '__proto__' || id === 'constructor' || id === 'prototype') return;
const li = {
type: 'spot',
ltype: 1,
x: +args.X,
y: +args.Y,
color: toHexColor(args.COLOR) || '#ffffff',
radius: +args.RADIUS,
direction: +args.DIRECTION,
arc: +args.ANGLE,
softness: +args.SOFTNESS * (Math.PI / 180),
width: 0,
height: 0
};
this._cacheRGB(li, li.color);
this.lights[id] = li;
this._markDirty();
}
createAreaLight(args) {
const id = Scratch.Cast.toString(args.ID);
if (id === 'ALL' || id === '__proto__' || id === 'constructor' || id === 'prototype') return;
const li = {
type: 'area',
ltype: 2,
x: +args.X,
y: +args.Y,
color: toHexColor(args.COLOR) || '#ffffff',
width: +args.WIDTH,
height: +args.HEIGHT,
softness: +args.SOFTNESS,
radius: 0,
direction: 0,
arc: 360
};
this._cacheRGB(li, li.color);
this.lights[id] = li;
this._markDirty();
}
createLightKind(args) {
const id = Scratch.Cast.toString(args.ID);
if (id === 'ALL' || id === '__proto__' || id === 'constructor' || id === 'prototype') return;
const key = Scratch.Cast.toString(args.KIND);
const kind = LIGHT_KINDS[key] || LIGHT_KINDS.point;
const radiusIn = Scratch.Cast.toNumber(args.RADIUS);
const rawColor = toHexColor(args.COLOR);
const colorIn = (rawColor && rawColor.toLowerCase() !== '#ffffff') ? rawColor : '';
const li = {
type: kind.shape,
ltype: kind.ltype,
x: Scratch.Cast.toNumber(args.X),
y: Scratch.Cast.toNumber(args.Y),
color: colorIn || kind.color,
radius: radiusIn > 0 ? radiusIn : kind.radius,
width: kind.width,
height: kind.height,
direction: kind.direction,
arc: kind.arc,
softness: kind.softness
};
this._cacheRGB(li, li.color);
this.lights[id] = li;
this._markDirty();
}
kindHelp() {
alert(
'灯光种类一览：\n' +
'· 点光 point —— 最普通的圆形光\n' +
'· 聚光 spot —— 带方向的锥形光\n' +
'· 面光 area —— 矩形柔光（适合灯带、屏幕）\n' +
'· 火把 torch —— 暖色 + 剧烈闪烁 + 火苗\n' +
'· 烛光 candle —— 小范围、轻微跳动\n' +
'· 篝火 campfire —— 大范围横椭圆暖光 + 余烬\n' +
'· 灯笼 lantern —— 稳定暖光晕 + 亮边\n' +
'· 窗光 window —— 带十字窗棂的矩形柔光\n' +
'· 霓虹 neon —— 灯管 + 强泛光 + 电流噪声\n' +
'· 魔法 magic —— 花瓣状呼吸光晕 + 星芒\n' +
'· 萤火 firefly —— 极小的亮点 + 闪烁\n' +
'· 手电 flashlight —— 硬边光锥 + 中心热点\n' +
'· 舞台灯 stage —— 软边光锥 + 光雾\n\n' +
'半径填 0 会用该灯种的预设半径；颜色可以用「设置光源颜色」积木改。'
);
}
setLightKind(args) {
const id = Scratch.Cast.toString(args.ID);
const key = Scratch.Cast.toString(args.KIND);
const kind = LIGHT_KINDS[key];
if (!kind) return;
const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
for (const k of ids) {
if (!Object.prototype.hasOwnProperty.call(this.lights, k)) continue;
const li = this.lights[k];
li.ltype = kind.ltype;
li.type = kind.shape;
li.width = kind.width;
li.height = kind.height;
li.direction = kind.direction;
li.arc = kind.arc;
li.softness = kind.softness;
if (!(li.radius > 0) && kind.radius) li.radius = kind.radius;
}
if (ids.length) this._markDirty();
}
setLightProp(args) {
const id = Scratch.Cast.toString(args.ID);
const prop = Scratch.Cast.toString(args.PROP);
if (!LIGHT_NUMERIC_PROPS.has(prop)) return;
const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
for (const k of ids) {
if (Object.prototype.hasOwnProperty.call(this.lights, k)) this.lights[k][prop] = Scratch.Cast.toNumber(args.VAL);
}
if (ids.length) this._markDirty();
}
changeLightProp(args) {
const id = Scratch.Cast.toString(args.ID);
const prop = Scratch.Cast.toString(args.PROP);
if (!LIGHT_NUMERIC_PROPS.has(prop)) return;
const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
for (const k of ids) {
if (Object.prototype.hasOwnProperty.call(this.lights, k)) this.lights[k][prop] += Scratch.Cast.toNumber(args.VAL);
}
if (ids.length) this._markDirty();
}
setLightXY(args) {
const id = Scratch.Cast.toString(args.ID);
const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
for (const k of ids) {
if (Object.prototype.hasOwnProperty.call(this.lights, k)) {
this.lights[k].x = +args.X;
this.lights[k].y = +args.Y;
}
}
if (ids.length) this._markDirty();
}
setLightColor(args) {
const id = Scratch.Cast.toString(args.ID);
const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
for (const k of ids) {
if (Object.prototype.hasOwnProperty.call(this.lights, k)) {
const c = toHexColor(args.COLOR);
if (c) {
this.lights[k].color = c;
this._cacheRGB(this.lights[k], c);
}
}
}
if (ids.length) this._markDirty();
}
getLightProp(args) {
const id = Scratch.Cast.toString(args.ID);
const prop = Scratch.Cast.toString(args.PROP);
if (!LIGHT_ALL_PROPS.has(prop)) return '';
if (!Object.prototype.hasOwnProperty.call(this.lights, id)) return '';
const val = this.lights[id][prop];
return val !== undefined ? val : '';
}
getLightIds() {
return JSON.stringify(Object.keys(this.lights));
}
allLightsHint() {
alert('把光源 ID 填成「ALL」，就能一次修改场景中所有光源！\n\nSet the light ID field to "ALL" to apply any change to every light on the scene at once!');
}
lightExists(args) {
const id = Scratch.Cast.toString(args.ID);
return Object.prototype.hasOwnProperty.call(this.lights, id);
}
deleteLight(args) {
const id = Scratch.Cast.toString(args.ID);
if (Object.prototype.hasOwnProperty.call(this.lights, id)) delete this.lights[id];
this._markDirty();
}
clearLights() {
this.lights = {};
this._markDirty();
}
toggleLight(args) {
this.visible = (args.STATE === 'show');
this._markDirty();
}
addOccluder(args) {
const raw = Scratch.Cast.toString(args.ID).trim();
if (raw === '__proto__' || raw === 'constructor' || raw === 'prototype') return;
if (Object.keys(this.occluders).length >= 20) return;
const id = raw || ('occ' + (++occCounter));
this.occluders[id] = {
x: Scratch.Cast.toNumber(args.X),
y: Scratch.Cast.toNumber(args.Y),
w: Math.abs(Scratch.Cast.toNumber(args.W)),
h: Math.abs(Scratch.Cast.toNumber(args.H))
};
this._markDirty();
}
removeOccluder(args) {
const id = Scratch.Cast.toString(args.ID);
if (Object.prototype.hasOwnProperty.call(this.occluders, id)) delete this.occluders[id];
this._markDirty();
}
clearOccluders() {
this.occluders = {};
this._occData = null;
this._markDirty();
}
setShadows(args) {
this.shadows = Scratch.Cast.toString(args.STATE) === 'on';
this._markDirty();
}
setAutoOccluders(args) {
this.autoOccluders = Scratch.Cast.toString(args.STATE) === 'on';
this._markDirty();
}
setShadowSoft(args) {
this.shadowSoft = Math.max(0, Math.min(0.2, Scratch.Cast.toNumber(args.VALUE)));
this._markDirty();
}
followLight(args, util) {
const id = Scratch.Cast.toString(args.ID);
if (!Object.prototype.hasOwnProperty.call(this.lights, id)) return;
const on = Scratch.Cast.toString(args.STATE) === 'on';
let name = Scratch.Cast.toString(args.SPRITE);
if (name === '_myself_') {
const t = util && util.target;
name = (t && t.sprite && t.sprite.name) ? t.sprite.name : '';
}
this.lights[id].followName = (on && name) ? name : null;
this._markDirty();
}
setExposure(args) {
this.exposure = Math.max(0, Math.min(4, Scratch.Cast.toNumber(args.VALUE)));
this._saveRenderSettings();
this._markDirty();
}
setVignette(args) {
this.vignette = Math.max(0, Math.min(1, Scratch.Cast.toNumber(args.VALUE)));
this._saveRenderSettings();
this._markDirty();
}
applyStyle(args) {
const key = Scratch.Cast.toString(args.STYLE);
const st = STYLES[key];
if (!st) return;
this.ambient = st.ambient;
this._ambientRGB = this.hexToRgb(st.ambient);
this.exposure = st.exposure;
this.vignette = st.vignette;
this.bloomAmount = st.bloomAmount;
this.bloomRadius = st.bloomRadius;
this.bloomThreshold = st.bloomThreshold;
this.contrast = st.contrast;
this.colorTemp = st.colorTemp;
this.shadowSoft = st.shadowSoft;
this._saveRenderSettings();
this._markDirty();
}
}
Scratch.extensions.register(new LightExtension());
})(Scratch);