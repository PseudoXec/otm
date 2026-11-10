import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StackTableDirective } from './stack-table.directive';

@Component({
  standalone: true,
  imports: [StackTableDirective],
  template: `
    <table class="meap-table">
      <thead><tr><th>Name</th><th>Batch</th><th class="text-right">Action</th></tr></thead>
      <tbody>
        @for (r of rows(); track r) { <tr><td>{{ r }}</td><td>B1</td><td><button>View</button></td></tr> }
        @if (rows().length === 0) { <tr><td colspan="3">Nothing yet</td></tr> }
      </tbody>
    </table>
  `
})
class HostComponent {
  rows = signal<string[]>(['Ana']);
}

describe('StackTableDirective', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const flush = async () => { fixture.detectChanges(); await new Promise((r) => setTimeout(r)); };
    await flush();
    return { fixture, el, flush };
  }

  it('labels cells from their column headers and restores table roles', async () => {
    const { el } = await setup();
    const cells = Array.from(el.querySelectorAll('tbody td'));
    expect(cells.map((c) => c.getAttribute('data-label'))).toEqual(['Name', 'Batch', '']); // the Action column is deliberately unlabelled
    expect(el.querySelector('table')!.getAttribute('role')).toBe('table');
    expect(el.querySelector('tbody tr')!.getAttribute('role')).toBe('row');
    expect(cells[0].getAttribute('role')).toBe('cell');
    expect(el.querySelector('table')!.classList.contains('stack-table')).toBe(true);
  });

  it('labels rows added later and leaves full-width (colspan) cells unlabelled', async () => {
    const { fixture, el, flush } = await setup();
    fixture.componentInstance.rows.set(['Ana', 'Ben']);
    await flush();
    const rows = el.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[1].querySelector('td')!.getAttribute('data-label')).toBe('Name');

    fixture.componentInstance.rows.set([]);
    await flush();
    expect(el.querySelector('tbody td')!.getAttribute('data-label')).toBe('');
  });
});
