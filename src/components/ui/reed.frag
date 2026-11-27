precision highp float;
uniform vec2 size, pointer;
uniform float pane, flutes, angle, frost, scalePx;
uniform vec2 centers[4];
uniform vec3 palette[6];
uniform sampler2D lettering;

float noise(vec2 p) {
  vec3 h = fract(vec3(p.xyx) * .1031);
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}
vec3 scene(vec2 p) {
  vec3 sum = palette[0] * 5.5;
  float total = 5.5;
  for (int j = 0; j < 4; j++) {
    vec2 d = p - centers[j];
    float k = dot(d,d) + .03;
    float weight = inversesqrt(k) / k;
    sum += weight * palette[j+1];
    total += weight;
  }
  float mask = texture2D(lettering, clamp(p, 0., 1.)).r;
  if (any(lessThan(p, vec2(0.))) || any(greaterThan(p, vec2(1.)))) mask = 0.;
  return mix(sum / total, palette[5], mask);
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y-gl_FragCoord.y);
  vec2 uv = px/size;
  float edge = (uv.x-pane)*size.x/scalePx;
  vec3 col;
  if (edge < 0.) {
    col = scene(uv) * (1. - .16*(1.-smoothstep(0.,30.,-edge)));
  } else {
    vec2 across = vec2(cos(angle),sin(angle));
    vec2 along = vec2(-across.y,across.x);
    float pitch = size.x/flutes;
    vec2 relative = px-vec2(pane*size.x,.5*size.y);
    float s = dot(relative,across)/pitch;
    float t = 2.*fract(s)-1.;
    vec2 axis = px - across*.5*t*pitch;
    col = vec3(0.);
    float jitter = noise(floor(px));
    for(int j=0;j<6;j++) {
      float rank = (float(j)+fract(jitter+float(j)*.618034))/6.;
      float offsetT = t+(rank*2.-1.)*frost*.9;
      float slide = (noise(floor(px)+float(j)*19.37)-.5)*frost*.18*pitch;
      vec2 base = (axis + along*slide)/size;
      vec2 bend = across*(-1.5*.5*offsetT*pitch)/size;
      col += vec3(scene(base+.93*bend).r, scene(base+bend).g, scene(base+1.07*bend).b);
    }
    col /= 6.;
    col *= 1.-.30*smoothstep(.7,1.,abs(t));
    col = col*vec3(.965,.99,.985)+.035;
    float shoulder = -.55 + (pointer.x-.5)*.5;
    float distanceToLight = t-shoulder;
    float strength = .17+.065*sin(dot(px,along)/size.y*5.+pointer.y*2.);
    col += strength*exp(-distanceToLight*distanceToLight/(.055*.055));
    col += .063*exp(-(distanceToLight-.95)*(distanceToLight-.95)/(.22*.22));
    col *= 1.-.22*(1.-smoothstep(3.,29.,edge));
    col = mix(col,vec3(1.,.99,.96),.88*(1.-smoothstep(0.,3.,edge)));
  }
  col *= 1.-.10*smoothstep(.15,.78,length(uv-.5));
  col += (noise(px+7.3)-.5)*.009;
  gl_FragColor = vec4(col,1.);
}
