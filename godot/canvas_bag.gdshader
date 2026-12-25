shader_type spatial;
uniform sampler2D fabric : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D fibers : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D pores : repeat_enable, filter_linear_mipmap;
uniform sampler2D grime : repeat_enable, filter_linear_mipmap;
varying vec3 local;
varying float tone;
varying vec3 world;

void vertex() {
	tone = fract(sin(float(INSTANCE_ID)*13.2)*132.34);
	vec3 p = VERTEX*2.0;
	p = sign(p)*pow(abs(p),vec3(0.46,0.61,0.5));
	float end = smoothstep(0.56,1.0,abs(p.x));
	p.y *= 0.93 - 0.45*end + 0.08*sin(p.x*8.0+tone*6.0+p.z*2.0);
	p.y += (0.095+0.08*end)*sin(p.x*4.0 + p.z*3.0 + tone*7.0);
	p.z *= 0.96 - end*0.08 + 0.07*sin(p.x*6.0+tone*4.0) + end*0.04*sin(p.y*11.0);
	p.x += sign(p.x)*end*0.06*cos(p.z*3.5+tone*2.0);
	p.y += sin(p.x*14.0+p.z*6.0+tone*6.0)*0.024;
	local = p;
	VERTEX = p*0.5;
	world = (MODEL_MATRIX*vec4(VERTEX,1.0)).xyz;
}

void fragment() {
	vec2 uv = vec2(local.x*0.53,local.y*0.21-local.z*0.4)+tone;
	float soil = texture(grime,world.xy*1.3+world.zy*0.4).g*0.56;
	float coarse = texture(grime,uv*4.1).g*0.7;
	float stain = smoothstep(0.25,0.58,soil*0.7+coarse*0.28+0.21*max(1.0-world.y*2.4,0.0));
	float canvas = texture(fabric,uv).r;
	float rim = smoothstep(0.36,1.0,max(abs(local.y),abs(local.x)));
	float seam = 1.0-smoothstep(0.005,0.034,abs(local.y+0.062*sin(local.x*4.5+tone)));
	float fold = sin(local.x*19.0+local.y*3.5+tone*9.0)*pow(abs(local.x),3.0);
	vec3 color = mix(vec3(0.20,0.18,0.115),vec3(0.099,0.105,0.064),tone);
	color = mix(color,vec3(0.046,0.031,0.019),stain);
	ALBEDO = color*(0.46+canvas*1.5+fold*0.16+coarse*0.5)*(1.0-rim*0.57)*(1.0-seam*0.38);
	NORMAL_MAP = texture(fibers,uv).rgb;
	NORMAL_MAP_DEPTH = 0.72;
	ROUGHNESS = clamp(texture(pores,uv).g+0.1-stain*0.26,0.42,1.0);
	AO = 1.0-rim*0.5;
}
