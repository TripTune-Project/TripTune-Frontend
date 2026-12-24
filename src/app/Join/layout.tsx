import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Join TripTune | Create Your Account',
  description:
    'Sign up for TripTune to start planning your trips and exploring new destinations. Join now to create your personalized travel experience.',
  keywords: 'join, sign up, TripTune, travel planning, create account',
};

export default function JoinLayout({ children }: { children: ReactNode }) {
  return children;
}
