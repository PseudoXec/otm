import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SidebarComponent } from './sidebar.component';
import { AuthService } from '../../../services/auth.service';

describe('SidebarComponent keyboard navigation', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: () => ({ name: 'T A', role: 'admin', dashboards: ['scholarship'] }), logout: () => ({ subscribe() {} }) } }
      ]
    });
    const fixture = TestBed.createComponent(SidebarComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const nav = fixture.nativeElement.querySelector('nav') as HTMLElement;
    const links = Array.from(nav.querySelectorAll<HTMLElement>('.nav-link'));
    const press = (key: string) => {
      const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      (document.activeElement as HTMLElement).dispatchEvent(ev);
      return ev;
    };
    return { links, press };
  }

  it('moves focus with arrows, wraps at the ends, and supports Home/End', () => {
    const { links, press } = setup();
    expect(links.length).toBeGreaterThan(2);
    links[0].focus();
    press('ArrowDown');
    expect(document.activeElement).toBe(links[1]);
    press('ArrowUp');
    press('ArrowUp');
    expect(document.activeElement).toBe(links[links.length - 1]);
    press('ArrowRight');
    expect(document.activeElement).toBe(links[0]);
    press('End');
    expect(document.activeElement).toBe(links[links.length - 1]);
    press('Home');
    expect(document.activeElement).toBe(links[0]);
  });

  it('ignores other keys', () => {
    const { links, press } = setup();
    links[0].focus();
    const ev = press('a');
    expect(ev.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(links[0]);
  });
});
