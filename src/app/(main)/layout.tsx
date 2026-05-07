import React from 'react';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import Sidebar from '@/components/Sidebar';
import { validateSession, getClientIpFromHeaders } from '@/lib/auth';

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerStore = await headers();
  const ip = getClientIpFromHeaders(headerStore);

  const session = await validateSession(ip);

  if (!session) {
    redirect('/login');
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: 'var(--background)' }}>
      <Sidebar role={session.user.role} />
      <div className="main-content" style={{
        flex: 1,
        marginLeft: '260px',
        padding: '32px 40px',
        overflowY: 'auto',
        minHeight: '100vh',
      }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          {children}
        </div>
      </div>
    </div>
  );
}
