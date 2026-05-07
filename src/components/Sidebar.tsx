"use client";
import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

interface SidebarProps {
  role: string;
}

export default function Sidebar({ role }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  
  const navItems = [
    { name: 'Dashboard', path: '/', icon: '📊' },
    { name: 'Notices', path: '/notices', icon: '📢' },
    { name: 'Threads', path: '/threads', icon: '💬' },
    { name: 'Resources', path: '/resources', icon: '📁' },
    { name: 'Admin', path: '/admin', icon: '⚙️' },
  ].filter(item => {
    if (item.name === 'Admin' && role !== 'MODERATOR') {
      return false;
    }
    if (item.name === 'Resources' && role === 'ALUMNI') {
      return false;
    }
    return true;
  });

  return (
    <aside className="sidebar" style={{
      width: '260px',
      height: '100vh',
      position: 'fixed',
      left: 0,
      top: 0,
      borderRight: '1px solid var(--border)',
      backgroundColor: 'var(--surface-container)',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 10,
    }}>
      {/* Logo */}
      <div style={{ padding: '28px 24px 24px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: '16px',
            fontWeight: '800',
            fontFamily: 'var(--font-display)',
          }}>CA</div>
          <div>
            <h2 style={{ fontSize: '16px', color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: 0, fontFamily: 'var(--font-display)', fontWeight: 700 }}>
              Cyber Archive
            </h2>
            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: 500, marginTop: '1px' }}>
              Knowledge Platform
            </div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px', padding: '16px 12px', overflowY: 'auto' }}>
        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '8px 12px 8px', marginBottom: '4px' }}>
          Navigation
        </div>
        {navItems.map((item) => {
          const isActive = pathname === item.path || (item.path !== '/' && pathname?.startsWith(item.path));
          
          return (
            <Link key={item.path} href={item.path} style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: isActive ? 'var(--primary-subtle)' : 'transparent',
              color: isActive ? 'var(--primary)' : 'var(--text-secondary)',
              textDecoration: 'none',
              fontWeight: isActive ? '600' : '500',
              fontSize: '14px',
              transition: 'all var(--transition-fast)',
            }}>
              <span style={{ fontSize: '16px', width: '24px', textAlign: 'center' }}>{item.icon}</span>
              <span>{item.name}</span>
              {isActive && (
                <div style={{
                  marginLeft: 'auto',
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: 'var(--primary)',
                }} />
              )}
            </Link>
          );
        })}
      </nav>
      
      {/* Footer */}
      <div style={{ padding: '20px', borderTop: '1px solid var(--border)' }}>
        <button 
          onClick={async () => {
            if (isSigningOut) return;
            setIsSigningOut(true);
            try {
              await fetch('/api/auth/logout', { method: 'POST' });
              router.replace('/login');
              router.refresh();
            } catch (err) {
              console.error(err);
              setIsSigningOut(false);
            }
          }}
          disabled={isSigningOut}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            fontSize: '13px',
            color: 'var(--text-inverse)',
            backgroundColor: isSigningOut ? 'var(--secondary)' : 'var(--primary)',
            padding: '10px 16px',
            borderRadius: 'var(--radius-md)',
            border: 'none',
            cursor: isSigningOut ? 'not-allowed' : 'pointer',
            width: '100%',
            fontWeight: 600,
            transition: 'all var(--transition-fast)',
            boxShadow: 'var(--shadow-sm)',
            opacity: isSigningOut ? 0.7 : 1,
          }}
        >
          {isSigningOut ? (
            <>
              <div className="spinner" style={{ width: '14px', height: '14px', borderTopColor: 'var(--text-inverse)' }} />
              <span>Signing out...</span>
            </>
          ) : (
            <>
              <span>🚪</span> Sign Out
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
