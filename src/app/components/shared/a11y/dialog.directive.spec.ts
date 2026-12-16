import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogDirective } from './dialog.directive';

@Component({
  standalone: true,
  imports: [DialogDirective],
  template: `
    <button id="opener" (click)="open.set(true)">Open</button>
    @if (open()) {
      <div id="dlg" appDialog (dialogClose)="closed.update(n => n + 1)">
        <h2>Edit thing</h2>
        <input id="first" />
        <button id="last">Save</button>
      </div>
    }
  `
})
class HostComponent {
  open = signal(false);
  closed = signal(0);
}

describe('DialogDirective', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const opener = fixture.nativeElement.querySelector('#opener') as HTMLButtonElement;
    opener.focus();
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    const dlg = fixture.nativeElement.querySelector('#dlg') as HTMLElement;
    return { fixture, opener, dlg };
  }

  it('sets dialog role, aria-modal and labels it from its heading', async () => {
    const { dlg } = await setup();
    expect(dlg.getAttribute('role')).toBe('dialog');
    expect(dlg.getAttribute('aria-modal')).toBe('true');
    const id = dlg.getAttribute('aria-labelledby')!;
    expect(dlg.querySelector('h2')!.id).toBe(id);
  });

  it('moves focus to the first field on open', async () => {
    const { dlg } = await setup();
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement).toBe(dlg.querySelector('#first'));
  });

  it('Escape asks the owner to close', async () => {
    const { fixture, dlg } = await setup();
    dlg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(fixture.componentInstance.closed()).toBe(1);
  });

  it('traps Tab with CDK focus-trap anchors around the panel, and removes them on close', async () => {
    const { fixture, dlg } = await setup();
    const anchors = () => document.querySelectorAll('.cdk-focus-trap-anchor');
    expect(anchors().length).toBe(2);
    expect(dlg.previousElementSibling?.classList.contains('cdk-focus-trap-anchor')).toBe(true);
    expect(dlg.nextElementSibling?.classList.contains('cdk-focus-trap-anchor')).toBe(true);
    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    expect(anchors().length).toBe(0);
  });

  it('returns focus to the opener when it closes', async () => {
    const { fixture, opener } = await setup();
    await new Promise((r) => setTimeout(r));
    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    expect(document.activeElement).toBe(opener);
  });
});
