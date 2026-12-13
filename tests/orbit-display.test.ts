import { expect, it, vi } from 'vitest';
import { createHDRDisplay } from '../scripts/orbit/display.ts';

function setup() {
  const source = document.createElement('canvas');
  document.body.append(source);
  const range = Object.assign(new EventTarget(), { matches: true });
  const context = {
    configure: vi.fn(),
    getConfiguration: vi.fn(() => ({ toneMapping: { mode: 'extended' } })),
    unconfigure: vi.fn(),
  };
  const device = Object.assign(new EventTarget(), {
    pushErrorScope: vi.fn(),
    popErrorScope: vi.fn(),
    createShaderModule: vi.fn(),
    createRenderPipelineAsync: vi.fn(),
    destroy: vi.fn(),
    lost: new Promise(() => {}),
  });
  const requestAdapter = vi.fn().mockResolvedValue({ limits: {}, requestDevice: () => device });
  vi.stubGlobal('navigator', { gpu: { requestAdapter } });
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('matchMedia', () => range);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as GPUCanvasContext);
  return { source, range, requestAdapter, context, device, fallback: vi.fn() };
}

it('keeps WebGL output when the display or browser lacks extended range', async () => {
  const { source, range, requestAdapter, context, device, fallback } = setup();
  range.matches = false;
  expect(await createHDRDisplay(source, fallback)).toBeUndefined();
  expect(requestAdapter).not.toHaveBeenCalled();
  range.matches = true;
  context.getConfiguration.mockReturnValue({ toneMapping: { mode: 'standard' } });
  expect(await createHDRDisplay(source, fallback)).toBeUndefined();
  expect(source.nextElementSibling).toBeNull();
  expect(device.destroy).toHaveBeenCalledOnce();
  expect(fallback).not.toHaveBeenCalled();
});

it('keeps WebGL output if the display loses extended range during pipeline creation', async () => {
  const { source, range, device, fallback } = setup();
  device.createRenderPipelineAsync.mockImplementationOnce(() => {
    range.matches = false;
    range.dispatchEvent(new Event('change'));
  });
  expect(await createHDRDisplay(source, fallback)).toBeUndefined();
  expect(source.nextElementSibling).toBeNull();
  expect(device.destroy).toHaveBeenCalledOnce();
  expect(fallback).not.toHaveBeenCalled();
});

it('restores the original canvas once when moving off an HDR screen', async () => {
  const { source, range, context, device, fallback } = setup();
  const output = await createHDRDisplay(source, fallback);
  expect(output?.white).toBeLessThan(1);
  expect(context.configure).toHaveBeenCalledWith(expect.objectContaining({
    format: 'rgba16float', toneMapping: { mode: 'extended' },
  }));
  expect(source.nextElementSibling?.getAttribute('aria-hidden')).toBe('true');
  range.matches = false;
  range.dispatchEvent(new Event('change'));
  device.dispatchEvent(new Event('uncapturederror'));
  output?.dispose();
  expect(source.nextElementSibling).toBeNull();
  expect(fallback).toHaveBeenCalledOnce();
  expect(device.destroy).toHaveBeenCalledOnce();
});
