shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, depth_draw_never;
uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
uniform bool flames = false;
uniform float seed = 0.0;

void vertex() {
	mat4 facing = INV_VIEW_MATRIX;
	facing[3] = MODEL_MATRIX[3];
	facing[1] = vec4(0.0,1.0,0.0,0.0);
	MODELVIEW_MATRIX = VIEW_MATRIX * facing;
}

void fragment() {
	float t = TIME * (flames ? 0.92 : 0.072) + seed;
	vec2 uv = UV;
	uv.x += uv.y * (flames ? 0.12 : 0.28);
	float a = texture(grain,uv*0.33 + vec2(0.0,t*0.4)).r;
	float b = texture(grain,uv*vec2(0.63,0.42) + vec2(a*0.13,t)).r;
	float c = texture(grain,uv*1.33 + vec2(-0.11*t,b*0.1+t*1.7)).r;
	float billow = 0.52*a+0.34*b+0.14*c;
	float offset = (UV.x-0.5)+(a-0.5)*0.18;
	float h = 1.0-UV.y;
	if (flames) {
		float heat = billow*1.8-0.61*h-abs(offset)*0.63;
		ALBEDO = mix(vec3(1.7,0.12,0.007),vec3(5.8,2.45,0.24),smoothstep(0.62,1.0,heat));
		ALPHA = smoothstep(0.44,0.65,heat)*smoothstep(0.0,0.18,h)*(1.0-smoothstep(0.22,0.47,abs(offset)))*(1.0-smoothstep(0.55,1.0,h));
	} else {
		float width = 0.12+h*0.38;
		float dist = abs(offset-0.27*(h-0.48));
		float mask = (1.0-smoothstep(width*0.28,width,dist))*smoothstep(0.0,0.07,h)*(1.0-smoothstep(0.53,1.0,h));
		ALBEDO = mix(vec3(0.098,0.106,0.104),vec3(0.009,0.011,0.012),smoothstep(0.28,0.7,billow));
		ALBEDO += vec3(0.65,0.11,0.008)*exp(-h*18.0);
		ALPHA = mask*smoothstep(0.26,0.62,billow)*0.86;
	}
}
