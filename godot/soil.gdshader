shader_type spatial;

uniform sampler2D floor_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D floor_normal : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D floor_arm : repeat_enable, filter_linear_mipmap;
uniform sampler2D mud_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D mud_normal : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D mud_arm : repeat_enable, filter_linear_mipmap;
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
varying vec2 ground;

void vertex() {
	ground = VERTEX.xz;
}

void fragment() {
	vec2 p = ground;
	float broad = texture(grain,p*0.052).r;
	float grit = texture(grain,p*0.64).r;
	float d = abs(p.x - 3.4 - 2.8*sin(p.y*0.14) + (grit-0.5)*0.18);
	float trail = 1.0-smoothstep(1.15,2.35,d+broad*1.35-0.63+grit*0.28);
	float rut = 1.0-smoothstep(0.06,0.36,abs(d-0.82));
	float wet = smoothstep(0.6,0.69,broad*0.47+grit*0.27+rut*0.25+trail*0.035);
	vec2 a = p*0.29 + broad*0.085;
	vec2 b = p*0.42;
	float soil = max(trail,smoothstep(0.58,0.82,broad+0.16*grit));
	vec3 leaf = texture(floor_color,a).rgb;
	vec3 mud = texture(mud_color,b).rgb;
	vec3 detail = mix(texture(floor_normal,a).rgb,texture(mud_normal,b).rgb,soil);
	vec3 properties = mix(texture(floor_arm,a).rgb,texture(mud_arm,b).rgb,soil);
	vec3 dry = mix(leaf*vec3(0.92,1.04,0.88),mud,soil)*(0.57+broad*0.67);
	ALBEDO = mix(dry*(1.0-rut*0.44)*0.68,vec3(0.017,0.019,0.016),wet);
	NORMAL_MAP = mix(detail,vec3(0.5,0.5,1.0),wet*0.985);
	NORMAL_MAP_DEPTH = 1.15;
	ROUGHNESS = mix(properties.g*0.81,0.095,wet);
	AO = properties.r;
	SPECULAR = mix(0.35,0.5,wet);
}
