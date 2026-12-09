import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  OnInit,
  Output,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../services/auth.service';
import { DialogDirective } from '../a11y/dialog.directive';

/** Edit-profile dialog (photo, name, phone). Create it with @if and listen for (closed). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-profile-modal',
  standalone: true,
  imports: [FormsModule, DialogDirective],
  template: `
    <div class="backdrop" (click)="onBackdrop($event)">
      @if (auth.currentUser(); as user) {
        <div
          class="panel"
          (click)="$event.stopPropagation()"
          appDialog
          (dialogClose)="closed.emit()"
        >
          <div class="avatar-section">
            <div class="avatar-wrap">
              @if (form.avatar) {
                <img [src]="form.avatar" class="avatar-img" alt="Profile photo" />
              } @else {
                <div class="avatar-placeholder">{{ initials(form.name || user.name) }}</div>
              }
              <label class="avatar-upload" title="Change photo">
                <input type="file" accept="image/*" hidden (change)="onAvatarPicked($event)" />
                <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
                  <path
                    d="M4 5a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.586a1 1 0 01-.707-.293l-1.121-1.121A2 2 0 0011.172 3H8.828a2 2 0 00-1.414.586L6.293 4.707A1 1 0 015.586 5H4zm6 9a3 3 0 100-6 3 3 0 000 6z"
                  />
                </svg>
              </label>
            </div>
            <p class="hint">Click photo to change</p>
          </div>
          <h2 class="title">Edit Profile</h2>
          <div class="field">
            <label class="label">Email</label>
            <div class="readonly">{{ user.email }}</div>
          </div>
          <div class="field">
            <label class="label" for="pm-name">Full Name</label>
            <input
              id="pm-name"
              type="text"
              class="input"
              [(ngModel)]="form.name"
              placeholder="Your full name"
            />
          </div>
          <div class="field">
            <label class="label" for="pm-phone">Phone Number</label>
            <input
              id="pm-phone"
              type="tel"
              class="input"
              [(ngModel)]="form.phone"
              placeholder="+639xxxxxxxxx"
            />
          </div>
          @if (error) {
            <p class="error">{{ error }}</p>
          }
          <div class="footer">
            <button type="button" class="btn-cancel" (click)="closed.emit()">CANCEL</button>
            <button type="button" class="btn-save" (click)="save()">SAVE CHANGES</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .backdrop {
        position: fixed;
        inset: 0;
        z-index: 2000;
        background: rgba(15, 23, 42, 0.5);
        backdrop-filter: blur(3px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-2xl);
      }
      .panel {
        background: var(--bg-card);
        border-radius: var(--radius-3xl);
        width: 100%;
        max-width: 440px;
        padding: var(--space-3xl);
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
        max-height: 90vh;
        max-height: 90dvh;
        overflow-y: auto;
        box-sizing: border-box;
      }
      .title {
        font-size: var(--font-size-title-2xs);
        font-weight: 800;
        color: var(--text-main);
        margin: 0 0 var(--space-xl);
      }
      .avatar-section {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-sm);
        margin-bottom: var(--space-xl);
      }
      .avatar-wrap {
        position: relative;
        width: 80px;
        height: 80px;
      }
      .avatar-img,
      .avatar-placeholder {
        width: 80px;
        height: 80px;
        border-radius: var(--radius-circle);
        border: 3px solid var(--color-primary-ring);
      }
      .avatar-img {
        object-fit: cover;
      }
      .avatar-placeholder {
        background: var(--color-primary-subtle);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: var(--font-size-3xl);
        font-weight: 800;
        color: var(--color-primary);
      }
      .avatar-upload {
        position: absolute;
        inset: 0;
        border-radius: var(--radius-circle);
        background: rgba(0, 0, 0, 0.42);
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--text-white);
        opacity: 0;
        cursor: pointer;
        transition: opacity 0.15s ease;
      }
      .avatar-wrap:hover .avatar-upload,
      .avatar-wrap:focus-within .avatar-upload {
        opacity: 1;
      }
      .hint {
        margin: 0;
        font-size: var(--font-size-caption);
        color: var(--text-muted);
      }
      .field {
        margin-bottom: 0.9rem;
      }
      .label {
        display: block;
        font-size: var(--font-size-label);
        font-weight: 600;
        color: var(--text-dark);
        margin-bottom: 0.3rem;
      }
      .readonly {
        font-size: var(--font-size-sm);
        color: var(--text-muted);
        background: var(--bg-alt);
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: var(--space-sm) var(--space-md);
      }
      .input {
        width: 100%;
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 0.55rem var(--space-md);
        font-size: var(--font-size-sm);
        color: var(--text-main);
        background: var(--bg-card);
        outline: 2px solid transparent;
        font-family: inherit;
        box-sizing: border-box;
        transition: border-color 0.15s ease;
      }
      .input:focus {
        border-color: var(--color-primary);
        box-shadow: 0 0 0 2px rgba(0, 121, 107, 0.15);
      }
      .error {
        font-size: var(--font-size-label);
        color: var(--color-danger-dark);
        font-weight: 600;
        margin: 0 0 var(--space-md);
      }
      .footer {
        display: flex;
        justify-content: flex-end;
        gap: 0.65rem;
        margin-top: var(--space-xl);
        padding-top: var(--space-lg);
        border-top: 1px solid var(--bg-gray);
      }
      .btn-cancel,
      .btn-save {
        font-size: var(--font-size-label-sm);
        font-weight: 700;
        cursor: pointer;
        border-radius: var(--radius-base);
      }
      .btn-cancel {
        padding: 0.55rem 1.1rem;
        background: transparent;
        color: var(--text-muted);
        border: 1px solid var(--border-color);
      }
      .btn-cancel:hover {
        background: var(--bg-gray);
      }
      .btn-save {
        padding: 0.55rem var(--space-xl);
        background: var(--color-primary);
        color: var(--text-white);
        border: none;
      }
      .btn-save:hover {
        background: var(--color-primary-deeper);
      }
    `,
  ],
})
export class ProfileModalComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);

  @Output() closed = new EventEmitter<void>();

  error = '';
  form = { name: '', phone: '', avatar: '' };

  ngOnInit(): void {
    const u = this.auth.currentUser();
    this.form = { name: u?.name ?? '', phone: u?.phone ?? '', avatar: u?.avatar ?? '' };
  }

  initials(name: string): string {
    const p = (name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
  }

  onBackdrop(e: MouseEvent): void {
    if (e.target === e.currentTarget) this.closed.emit();
  }

  onAvatarPicked(e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      this.error = 'Photo must be under 2 MB.';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.form.avatar = reader.result as string;
      this.error = '';
      this.cdr.markForCheck();
    };
    reader.readAsDataURL(file);
  }

  save(): void {
    if (!this.form.name.trim()) {
      this.error = 'Full name is required.';
      return;
    }
    this.auth.updateProfile({
      name: this.form.name.trim(),
      phone: this.form.phone.trim(),
      avatar: this.form.avatar || undefined,
    });
    this.closed.emit();
  }
}
