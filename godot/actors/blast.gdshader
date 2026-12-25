shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, depth_draw_never;
uniform sampler2D noise_map : repeat_enable, filter_linear_mipmap;
uniform float age;
uniform float seed;
uniform bool plume;

void vertex() {
	mat4 face = INV_VIEW_MATRIX;
	face[3] = MODEL_MATRIX[3];
	face[0].xyz *= length(MODEL_MATRIX[0].xyz);
	face[1].xyz *= length(MODEL_MATRIX[1].xyz);
	MODELVIEW_MATRIX = VIEW_MATRIX*face;
}

void fragment() {
	vec2 uv = UV-0.5;
	float motion = plume ? age*0.1 : age*0.35;
	vec2 q = UV*0.41 + vec2(seed, motion);
	float a = texture(noise_map,q).r;
	float b = texture(noise_map,q*2.2+vec2(a*0.13,motion)).r;
	float c = texture(noise_map,q*5.0+b*0.13).r;
	float density = 0.56*a+0.3*b+0.14*c;
	float shape = 1.0-smoothstep(0.21,0.47,length(uv)+(0.5-density)*0.28);
	float heat = density*1.6 + uv.y*0.56 - age*1.37;
	vec3 soot = mix(vec3(0.013,0.012,0.011),vec3(0.16,0.15,0.14),smoothstep(0.25,0.76,density));
	vec3 fire = mix(vec3(2.3,0.18,0.008),vec3(8.0,4.1,1.25),smoothstep(0.48,0.98,heat));
	ALBEDO = mix(soot,fire,smoothstep(0.21,0.48,heat));
	ALPHA = shape*smoothstep(0.16,0.50,density)*(1.0-smoothstep(0.46,1.6,age));
	if (plume) {
		ALBEDO = soot+vec3(0.58,0.095,0.006)*max(0.0,uv.y);
		ALPHA = shape*0.75*smoothstep(0.16,0.52,density)*smoothstep(0.0,0.8,age)*(1.0-smoothstep(10.0,15.0,age));
	}
}
