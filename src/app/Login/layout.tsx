import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Login | TripTune',
  description:
    'Log in to TripTune to manage your travel plans and explore top destinations.',
  keywords: 'login, TripTune, travel planning, access account',
};

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
