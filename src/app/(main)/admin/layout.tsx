import React from 'react';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { validateSession, getClientIpFromHeaders } from '@/lib/auth';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerStore = await headers();
  const ip = getClientIpFromHeaders(headerStore);

  const session = await validateSession(ip);

  if (!session || (session.user.role !== 'MODERATOR' && session.user.role !== 'ELDER')) {
    redirect('/');
  }

  return <>{children}</>;
}
