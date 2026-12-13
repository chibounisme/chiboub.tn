declare const GPUTextureUsage: { COPY_DST: number; RENDER_ATTACHMENT: number; TEXTURE_BINDING: number };

// Reserve highlight headroom while the frame crosses the 8-bit WebGL canvas.
const white = 0.6;
const shader = `
@group(0) @binding(0) var scene: texture_2d<f32>;
@vertex fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
    let corner = array(vec2f(-1,-1), vec2f(3,-1), vec2f(-1,3));
    return vec4f(corner[i], 0, 1);
}
@fragment fn present(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
    return vec4f(textureLoad(scene, vec2i(pixel.xy), 0).rgb / ${white}, 1);
}
`;

export async function createHDRDisplay(source: HTMLCanvasElement, fallback: () => void) {
  if (!navigator.gpu || !window.isSecureContext) return;
  const range = matchMedia('(dynamic-range: high)');
  if (!range.matches) return;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!context?.getConfiguration) return;
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return;
  const device = await adapter.requestDevice({
    requiredLimits: { maxTextureDimension2D: adapter.limits.maxTextureDimension2D },
  });
  let frame: GPUTexture | undefined;
  let group: GPUBindGroup;
  let closed = false;

  function dispose() {
    if (closed) return;
    closed = true;
    range.removeEventListener('change', disable);
    device.removeEventListener('uncapturederror', disable);
    canvas.remove();
    context!.unconfigure();
    frame?.destroy();
    device.destroy();
  }

  function disable() {
    if (closed) return;
    dispose();
    fallback();
  }

  try {
    const format = 'rgba16float';
    device.pushErrorScope('validation');
    context.configure({ device, format, toneMapping: { mode: 'extended' }, alphaMode: 'opaque' });
    if (await device.popErrorScope() || !range.matches || context.getConfiguration()?.toneMapping?.mode !== 'extended') {
      dispose();
      return;
    }
    const module = device.createShaderModule({ code: shader });
    const pipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'vertex' },
      fragment: { module, entryPoint: 'present', targets: [{ format }] },
    });
    if (!range.matches) {
      dispose();
      return;
    }
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.pointerEvents = 'none';
    source.after(canvas);
    range.addEventListener('change', disable);
    device.addEventListener('uncapturederror', disable);
    void device.lost.then(disable);
    return {
      white,
      dispose,
      present() {
        try {
          const { width, height } = source;
          if (!frame || frame.width !== width || frame.height !== height) {
            frame?.destroy();
            canvas.width = width;
            canvas.height = height;
            const usage = GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
            frame = device.createTexture({ size: [width, height], format: 'rgba8unorm', usage });
            group = device.createBindGroup({
              layout: pipeline.getBindGroupLayout(0),
              entries: [{ binding: 0, resource: frame.createView() }],
            });
          }
          device.queue.copyExternalImageToTexture({ source }, { texture: frame }, [width, height]);
          const encoder = device.createCommandEncoder();
          const pass = encoder.beginRenderPass({
            colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }],
          });
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, group);
          pass.draw(3);
          pass.end();
          device.queue.submit([encoder.finish()]);
        } catch {
          disable();
        }
      },
    };
  } catch {
    dispose();
  }
}
