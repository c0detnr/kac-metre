shader_type spatial;
uniform sampler2D cloth : repeat_enable, filter_linear_mipmap;
uniform sampler2D wrinkle : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D fiber : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D patina : repeat_enable, filter_linear_mipmap;
uniform bool gun = false;

void fragment() {
	vec3 color = pow(COLOR.rgb,vec3(2.2));
	float wear = texture(patina,UV*0.43).r;
	float small = texture(cloth,UV*3.3).r;
	float large = texture(cloth,UV*0.91).r;
	float grit = texture(patina,UV*1.7).r;
	if(gun){
		float scratch = smoothstep(0.81,0.91,grit*0.68+wear*0.23+small*0.24);
		ALBEDO = color*(0.85+1.03*large) + vec3(0.048,0.049,0.044)*scratch;
		METALLIC = 0.37;
		ROUGHNESS = 0.28+0.31*wear;
		NORMAL_MAP = texture(fiber,UV*0.99).rgb;
		NORMAL_MAP_DEPTH = 0.12;
	} else {
		// Retain leather, polymer and exposed skin from the source vertex colors.
		float textile = COLOR.a*(1.0-smoothstep(0.04,0.12,color.r-color.g))*smoothstep(0.018,0.068,color.g);
		float pattern = wear*0.73+grit*0.27;
		vec3 print_color = mix(vec3(0.57,0.51,0.38),vec3(1.06,1.15,0.94),smoothstep(0.44,0.49,pattern));
		print_color = mix(print_color,vec3(1.72,1.51,1.12),smoothstep(0.58,0.62,pattern));
		print_color = mix(print_color,vec3(0.39,0.36,0.26),smoothstep(0.68,0.74,grit*0.75+small*0.25));
		ALBEDO = color * mix(vec3(1.0),print_color,textile*0.9) * (0.72+small*0.55);
		vec3 n = texture(wrinkle,UV*1.25).rgb;
		n.xy += (texture(fiber,UV*1.36).xy-0.5)*0.58;
		NORMAL_MAP = n;
		NORMAL_MAP_DEPTH = 0.67;
		ROUGHNESS = 0.68+0.21*grit;
		RIM = 0.13*textile;
		RIM_TINT = 0.6;
	}
}
