import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ToastService } from './toast.service';
import { ConfirmService } from './confirm.service';
import { LoadingService } from './loading.service';

describe('ToastService', () => {
  it('stacks toasts, de-duplicates repeats and caps the visible list', () => {
    const toast = TestBed.inject(ToastService);
    toast.success('Saved.');
    toast.success('Saved.');
    expect(toast.toasts().length).toBe(1);
    expect(toast.toasts()[0].repeat).toBe(1);
    for (let i = 0; i < 6; i++) toast.info(`n${i}`);
    expect(toast.toasts().length).toBe(4);
    toast.clear();
    expect(toast.toasts()).toEqual([]);
  });

  it('turns errors into readable messages', () => {
    const toast = TestBed.inject(ToastService);
    toast.error(new Error('Batch not found.'));
    expect(toast.toasts()[0].message).toBe('Batch not found.');
    expect(toast.toasts()[0].kind).toBe('error');
  });
});

describe('ConfirmService', () => {
  it('resolves true on accept and false on cancel', async () => {
    const c = TestBed.inject(ConfirmService);
    const yes = c.ask({ title: 'T', message: 'M' });
    await c.accept();
    expect(await yes).toBe(true);
    const no = c.ask({ title: 'T', message: 'M' });
    c.cancel();
    expect(await no).toBe(false);
    expect(c.current()).toBeNull();
  });

  it('runs the action, and on failure closes, toasts and resolves false', async () => {
    const c = TestBed.inject(ConfirmService);
    const toast = TestBed.inject(ToastService);
    let ran = false;
    const ok = c.danger({ title: 'T', message: 'M', action: () => { ran = true; return of(true); } });
    await c.accept();
    expect(await ok).toBe(true);
    expect(ran).toBe(true);

    const bad = c.danger({ title: 'T', message: 'M', action: () => throwError(() => new Error('Nope.')) });
    await c.accept();
    expect(await bad).toBe(false);
    expect(toast.toasts().at(-1)?.message).toBe('Nope.');
    expect(c.working()).toBe(false);
  });

  it('queues a second dialog behind the first', async () => {
    const c = TestBed.inject(ConfirmService);
    const a = c.ask({ title: 'A', message: '' });
    const b = c.ask({ title: 'B', message: '' });
    expect(c.current()?.title).toBe('A');
    c.cancel();
    expect(await a).toBe(false);
    expect(c.current()?.title).toBe('B');
    c.cancel();
    expect(await b).toBe(false);
  });
});

describe('LoadingService', () => {
  it('is busy only while work is in flight', () => {
    const l = TestBed.inject(LoadingService);
    expect(l.busy()).toBe(false);
    l.begin();
    l.begin();
    expect(l.busy()).toBe(true);
    l.end();
    expect(l.busy()).toBe(true);
    l.end();
    expect(l.busy()).toBe(false);
  });
});
