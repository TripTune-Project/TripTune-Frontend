import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Reset Password | TripTune',
  description:
    'Reset your TripTune account password securely. Follow the steps to set a new password and regain access to your account.',
  keywords: 'reset password, change password, TripTune, account security',
};

export default function ChangePasswordLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
