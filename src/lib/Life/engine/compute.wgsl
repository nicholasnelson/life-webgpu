struct Uniforms {
    width: u32,
    height: u32,
};
@group(0) @binding(0) var<storage, read>  src : array<u32>;
@group(0) @binding(1) var<storage, read_write> dst : array<u32>;
@group(0) @binding(2) var<uniform> U : Uniforms;

fn idx(x: u32, y: u32) -> u32 { return y * U.width + x; }

@compute @workgroup_size(16,16)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
    if gid.x >= U.width || gid.y >= U.height { return; }
    let w = U.width; let h = U.height;
    let x = gid.x; let y = gid.y;

    var n: u32 = 0u;
    for (var dy: i32 = -1; dy <= 1; dy++) {
        for (var dx: i32 = -1; dx <= 1; dx++) {
            if dx == 0 && dy == 0 { continue; }
            let nx = u32((i32(x) + dx + i32(w)) % i32(w));
            let ny = u32((i32(y) + dy + i32(h)) % i32(h));
            n += (src[idx(nx, ny)] & 1u);
        }
    }
    let alive = src[idx(x, y)] & 1u;
    let born = select(0u, 1u, n == 3u);
    let stay = select(0u, 1u, n == 2u && alive == 1u);
    dst[idx(x, y)] = (born | stay);
}
