struct Uniforms {
    width: u32,
    height: u32,
};
@group(0) @binding(0) var<storage, read> state : array<u32>;
@group(0) @binding(1) var<uniform> U : Uniforms;

struct VSOut {
    @builtin(position) pos: vec4<f32>,
    @location(0) uv: vec2<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VSOut {
    var pos = array<vec2<f32>,3>(vec2(-1.0, -3.0), vec2(-1.0, 1.0), vec2(3.0, 1.0));
    var uv = array<vec2<f32>,3>(vec2(0.0, 2.0), vec2(0.0, 0.0), vec2(2.0, 0.0));
    return VSOut(vec4(pos[vi], 0.0, 1.0), uv[vi]);
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  // Map UV to integer grid coordinates
    let maxX = f32(U.width - 1u);
    let maxY = f32(U.height - 1u);
    let gx = u32(clamp(floor(in.uv.x * f32(U.width)), 0.0, maxX));
    let gy = u32(clamp(floor(in.uv.y * f32(U.height)), 0.0, maxY));
    let alive = state[gy * U.width + gx] & 1u;
    let colorOn = vec4<f32>(1.0, 1.0, 1.0, 1.0);
    let colorOff = vec4<f32>(0.0, 0.0, 0.0, 1.0);
    return select(colorOff, colorOn, alive == 1u);
}
