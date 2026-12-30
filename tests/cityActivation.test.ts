import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountCityActivation, isCityActivationPlatform } from '../src/cityActivation.ts';
import { paidMember, threadsContent } from '../src/memberThreads.ts';

// Minimal DOM harness isolates the office adapter from the already tested
// production activation panel. Browser QA can use the unmocked panel instead.
class ElementStub {
  children: ElementStub[] = [];
  parent?: ElementStub;
  textContent = '';
  className = '';
  constructor(readonly tag: string) {}
  append(...children: ElementStub[]) {
    for (const child of children) {
      child.remove();
      child.parent = this;
      this.children.push(child);
    }
  }
  replaceChildren(...children: ElementStub[]) {
    for (const child of this.children) child.parent = undefined;
    this.children = [];
    this.append(...children);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
    this.parent = undefined;
  }
  setAttribute() {}
  addEventListener() {}
}
const texts = (element: ElementStub): string => [element.textContent, ...element.children.map(texts)].join(' ');

vi.mock('../src/memberThreads.ts', () => ({ paidMember: vi.fn(), threadsContent: vi.fn() }));
const auth = vi.mocked(paidMember);
const factory = vi.mocked(threadsContent);
const refresh = vi.fn(async (_resume?: boolean) => {});
const clear = vi.fn();
const setPreferredPlatform = vi.fn();
const openCodes = vi.fn();
let host: ElementStub;
let onActivationChange: (() => void) | undefined;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('document', { createElement: (tag: string) => new ElementStub(tag) });
  auth.mockResolvedValue(true);
  onActivationChange = undefined;
  host = new ElementStub('div');
  factory.mockImplementation(options => {
    onActivationChange = options?.onActivationChange;
    return {
      body: new ElementStub('section') as unknown as HTMLDivElement,
      refresh, clear, setPreferredPlatform, openCodes, disconnectWhatsApp: vi.fn(async () => {}),
    };
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('city activation office adapter', () => {
  it('opens the code editor from the guide only after verifying access', async () => {
    const activation = mountCityActivation(host as unknown as HTMLElement, {startWithCodes:true});
    auth.mockResolvedValueOnce(false);
    await activation.open();
    expect(openCodes).not.toHaveBeenCalled();
    await activation.open();
    expect(openCodes).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledBefore(openCodes);
  });

  it('does not open a late code editor after the user leaves', async () => {
    const activation = mountCityActivation(host as unknown as HTMLElement, {startWithCodes:true});
    refresh.mockImplementationOnce(async () => activation.close());
    await activation.open();
    expect(openCodes).not.toHaveBeenCalled();
  });

  it('supports only named office platforms', () => {
    expect(['whatsapp', 'threads', 'instagram'].every(isCityActivationPlatform)).toBe(true);
    expect(['facebook', 'ig', '', null, undefined].some(isCityActivationPlatform)).toBe(false);
  });

  it('opens the authenticated production panel with WA preference and same-browser QR resume', async () => {
    const onStateChange = vi.fn();
    const activation = mountCityActivation(host as unknown as HTMLElement, { onStateChange });
    await activation.open('whatsapp');
    expect(auth).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenCalledWith(expect.objectContaining({ lobby: true }));
    expect(setPreferredPlatform).toHaveBeenCalledWith('whatsapp');
    expect(refresh).toHaveBeenCalledWith(true);
    expect(texts(host)).toContain('Bu Salma · Status WhatsApp');
    expect(openCodes).not.toHaveBeenCalled();
    onActivationChange?.();
    expect(onStateChange).toHaveBeenCalledTimes(1);
    activation.close();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(host.children).toHaveLength(0);
    onActivationChange?.();
    expect(onStateChange).toHaveBeenCalledTimes(1);
  });

  it('switches the presentation preference, reuses the component, and allows a general chooser', async () => {
    const activation = mountCityActivation(host as unknown as HTMLElement);
    await activation.open('whatsapp');
    await activation.open('threads');
    await activation.open();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(2);
    expect(setPreferredPlatform.mock.calls).toEqual([['whatsapp'], ['threads'], [undefined]]);
    expect(refresh.mock.calls).toEqual([[true], [false], [true]]);
    expect(texts(host)).toContain('Kantor AUTOJUALAN');
  });

  it('resumes an existing WA QR on a same-office refresh without creating another panel', async () => {
    const activation = mountCityActivation(host as unknown as HTMLElement);
    await activation.open('whatsapp');
    await activation.refresh();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(refresh.mock.calls).toEqual([[true], [true]]);
  });

  it('opens the authenticated Instagram connection UI without implicit authorization', async () => {
    const activation = mountCityActivation(host as unknown as HTMLElement);
    await activation.open('instagram');
    await activation.refresh();
    expect(texts(host)).toContain('Pak Mali · Instagram');
    expect(texts(host)).toContain('Periksa jadwal Instagram Reels');
    expect(auth).toHaveBeenCalledTimes(1);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(setPreferredPlatform).toHaveBeenCalledWith('instagram');
    expect(refresh.mock.calls).toEqual([[false],[false]]);
  });

  it('keeps real controls inaccessible after an unverified session', async () => {
    auth.mockResolvedValue(false);
    const activation = mountCityActivation(host as unknown as HTMLElement);
    await activation.open('threads');
    expect(texts(host)).toContain('Akses member belum bisa diverifikasi');
    expect(texts(host)).toContain('Buka halaman akses member');
    expect(factory).not.toHaveBeenCalled();
    auth.mockResolvedValue(true);
    await activation.refresh();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(setPreferredPlatform).toHaveBeenCalledWith('threads');
    expect(refresh).toHaveBeenCalledWith(false);
  });

  it('ignores stale authorization after a user closes the office', async () => {
    let resolveAuth!: (result: boolean) => void;
    auth.mockImplementation(() => new Promise<boolean>(resolve => { resolveAuth = resolve; }));
    const activation = mountCityActivation(host as unknown as HTMLElement);
    const opening = activation.open('whatsapp');
    activation.close();
    resolveAuth(true);
    await opening;
    expect(factory).not.toHaveBeenCalled();
    expect(host.children).toHaveLength(0);
  });
});
