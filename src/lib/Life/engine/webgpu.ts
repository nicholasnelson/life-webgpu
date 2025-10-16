export type LifeOpts = {
    width: number; height: number;
    stepsPerFrame?: number;
    colors?: { on: [number, number, number, number]; off: [number, number, number, number] };
    seed?: Uint8Array | Uint32Array | (() => Uint8Array | Uint32Array);
};

export async function init(canvas: HTMLCanvasElement, opts: LifeOpts) {
    if (!('gpu' in navigator)) throw new Error('WebGPU not available');

    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('No adapter');
    const device = await adapter.requestDevice();
    const ctx = canvas.getContext('webgpu')!;
    const format = navigator.gpu.getPreferredCanvasFormat();
    // Ensure canvas drawing buffer matches simulation aspect (prevents stretch)
    const { width, height } = opts;
    const dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1));
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    // CSS sizing is controlled by the component

    ctx.configure({ device, format, alphaMode: 'premultiplied' });

    const cellCount = width * height;

    const bytesPerCell = Uint32Array.BYTES_PER_ELEMENT;
    const stateA = device.createBuffer({ size: cellCount * bytesPerCell, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
    const stateB = device.createBuffer({ size: cellCount * bytesPerCell, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });

    const rawSeed = typeof opts.seed === 'function' ? opts.seed() : (opts.seed ?? new Uint8Array(cellCount));
    const seedU32: Uint32Array = rawSeed instanceof Uint32Array
        ? rawSeed
        : (() => {
            const out = new Uint32Array(cellCount);
            const src = rawSeed as Uint8Array;
            for (let i = 0; i < cellCount; i++) out[i] = src[i] & 1;
            return out;
        })();
    device.queue.writeBuffer(stateA, 0, seedU32.buffer, seedU32.byteOffset, seedU32.byteLength);

    const uCompute = device.createBuffer({
        size: 8, // two u32 values
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    }); // width,height

    const wh = new Uint32Array([width, height]);
    device.queue.writeBuffer(uCompute, 0, wh.buffer, wh.byteOffset, wh.byteLength);

    // pipelines
    const computeMod = device.createShaderModule({ code: await (await fetch(new URL('./compute.wgsl', import.meta.url))).text() });
    const renderMod = device.createShaderModule({ code: await (await fetch(new URL('./render.wgsl', import.meta.url))).text() });

    const computePipe = device.createComputePipeline({
        layout: 'auto',
        compute: { module: computeMod, entryPoint: 'main' }
    });

    const renderPipe = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module: renderMod, entryPoint: 'vs' },
        fragment: { module: renderMod, entryPoint: 'fs', targets: [{ format }] },
        primitive: { topology: 'triangle-list' }
    });

    const bind = (curr: GPUBuffer, next: GPUBuffer) => ({
        compute: device.createBindGroup({
            layout: computePipe.getBindGroupLayout(0), entries: [
                { binding: 0, resource: { buffer: curr } },
                { binding: 1, resource: { buffer: next } },
                { binding: 2, resource: { buffer: uCompute } },
            ]
        }),
        render: device.createBindGroup({
            layout: renderPipe.getBindGroupLayout(0), entries: [
                { binding: 0, resource: { buffer: curr } },
                { binding: 1, resource: { buffer: uCompute } },
            ]
        }),
    });

    let curr = stateA, next = stateB;
    let groups = bind(curr, next);

    function step(n = 1) {
        const encoder = device.createCommandEncoder();
        for (let i = 0; i < n; i++) {
            const pass = encoder.beginComputePass();
            pass.setPipeline(computePipe);
            pass.setBindGroup(0, groups.compute);
            const wgX = Math.ceil(width / 16);
            const wgY = Math.ceil(height / 16);
            pass.dispatchWorkgroups(wgX, wgY);
            pass.end();

            // swap
            [curr, next] = [next, curr];
            groups = bind(curr, next);
        }
        device.queue.submit([encoder.finish()]);
    }

    function render() {
        const encoder = device.createCommandEncoder();
        const view = ctx.getCurrentTexture().createView();
        const pass = encoder.beginRenderPass({
            colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }]
        });
        pass.setPipeline(renderPipe);
        pass.setBindGroup(0, groups.render);
        pass.draw(3);
        pass.end();
        device.queue.submit([encoder.finish()]);
    }

    return {
        step,
        render,
        device,
        setSeed: (data: Uint8Array | Uint32Array) => {
            const d = data instanceof Uint32Array ? data : (() => {
                const out = new Uint32Array(data.length);
                for (let i = 0; i < data.length; i++) out[i] = data[i] & 1;
                return out;
            })();
            device.queue.writeBuffer(curr, 0, d.buffer, d.byteOffset, d.byteLength);
        }
    };
}
