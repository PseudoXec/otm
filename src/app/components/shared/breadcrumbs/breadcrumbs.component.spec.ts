import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BreadcrumbsComponent, Crumb } from './breadcrumbs.component';
import { vi } from 'vitest';

describe('BreadcrumbsComponent', () => {
  function render(items: Crumb[]) {
    TestBed.configureTestingModule({ imports: [BreadcrumbsComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(BreadcrumbsComponent);
    fixture.componentInstance.items = items;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders nothing for an empty trail', () => {
    expect(render([]).querySelector('nav')).toBeNull();
  });

  it('links route crumbs, makes action crumbs buttons, and marks the last as the current page', () => {
    const action = vi.fn();
    const el = render([{ label: 'Dashboards', route: '/portal' }, { label: 'Exams', action }, { label: 'Batch 1' }]);
    expect(el.querySelector('a')!.getAttribute('href')).toBe('/portal');
    const btn = el.querySelector('button') as HTMLButtonElement;
    btn.click();
    expect(action).toHaveBeenCalled();
    const cur = el.querySelector('[aria-current="page"]')!;
    expect(cur.textContent!.trim()).toBe('Batch 1');
    expect(el.querySelectorAll('li').length).toBe(3);
  });
});
