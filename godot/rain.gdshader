shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled, fog_disabled;
varying float opacity;

void vertex() {
	vec3 p = MODEL_MATRIX[3].xyz;
	p.y = mod(p.y-TIME*(8.2+fract(p.x*14.0)*2.8),9.0);
	p.x += p.y*0.145;
	p.z += p.y*0.075;
	float range = distance(p,CAMERA_POSITION_WORLD);
	opacity = smoothstep(0.6,2.6,range)*(1.0-smoothstep(10.0,26.0,range));
	vec3 world = p + vec3(0.018,0.112,0.007)*VERTEX.y + INV_VIEW_MATRIX[0].xyz*VERTEX.x*clamp(range*0.0017,0.002,0.024);
	POSITION = PROJECTION_MATRIX*VIEW_MATRIX*vec4(world,1.0);
}

void fragment(){
	ALBEDO = vec3(0.59,0.68,0.77);
	ALPHA = opacity*0.115*sin(UV.y*3.14159);
}
