import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../../core/services/auth';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-forgot-password',
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './forgot-password.html'
})
export class ForgotPassword {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authService = inject(AuthService);

  public readonly successMessage = signal<string | null>(null);
  public readonly errorMessage = signal<string | null>(null);
  public readonly isLoading = signal<boolean>(false);
  public readonly fieldErrors = signal<Record<string, string>>({});

  public readonly forgotForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]]
  });

  public onSubmit(): void {
    if (this.forgotForm.invalid) {
      this.forgotForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.fieldErrors.set({});

    const emailAddress = this.forgotForm.value.email as string;

    this.authService.forgotPassword(emailAddress).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.successMessage.set('აღდგენის ინსტრუქცია გაიგზავნა თქვენს ელ. ფოსტაზე!');
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        console.error('პაროლის მოთხოვნის ერორი:', err);

        if (err.error?.fieldErrors) {
          this.fieldErrors.set(err.error.fieldErrors);
        } else {
          const serverError = err.error?.message || 'სერვერის შეცდომა, გთხოვთ სცადოთ მოგვიანებით.';
          this.errorMessage.set(serverError);
        }
      }
    });
  }
}