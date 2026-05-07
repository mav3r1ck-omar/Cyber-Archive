"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';

type ThreadAnswer = {
  id: string;
  body: string;
  createdAt: string;
  isVerified: boolean;
  author?: {
    fullName?: string;
    role?: string;
  };
};

type ThreadDetail = {
  id: string;
  title: string;
  body: string;
  isClosed: boolean;
  createdAt: string;
  author?: {
    fullName?: string;
  };
  answers?: ThreadAnswer[];
};

export default function ThreadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [thread, setThread] = useState<ThreadDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reply, setReply] = useState('');
  const [role, setRole] = useState<string>('MEMBER');

  const fetchThread = () => {
    fetch(`/api/threads/${id}`)
      .then(res => res.json())
      .then(data => setThread(data.thread))
      .catch(console.error)
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    if (id) {
      fetchThread();
      fetch('/api/auth/session')
        .then(res => res.json())
        .then(data => {
          if (data.user) setRole(data.user.role);
        })
        .catch(console.error);
    }
  }, [id]);

  const submitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    
    try {
      const res = await fetch(`/api/threads/${id}/answers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reply })
      });
      if (res.ok) {
        setReply('');
        fetchThread();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCloseToggle = async () => {
    try {
      const res = await fetch(`/api/threads/${id}`, { method: 'PATCH' });
      if (res.ok) {
        const data = await res.json();
        setThread(prev => prev ? { ...prev, isClosed: data.isClosed } : prev);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to permanently delete this thread and all its answers? This action cannot be undone.')) return;
    try {
      const res = await fetch(`/api/threads/${id}`, { method: 'DELETE' });
      if (res.ok) {
        router.replace('/threads');
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (isLoading) {
    return <div style={{ textAlign: 'center', padding: '60px', color: 'var(--primary-container)' }}><div className="glow-text">ACCESSING THREAD DATA...</div></div>;
  }

  if (!thread) {
    return <div style={{ textAlign: 'center', padding: '60px', color: 'var(--error)' }}>THREAD NOT FOUND OR ACCESS DENIED.</div>;
  }

  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <Link href="/threads" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '14px' }}>← Back to Channels</Link>
      </div>

      <div className="glass-card" style={{ padding: '32px', marginBottom: '32px', borderTop: '2px solid var(--primary-container)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
            <h1 style={{ fontSize: '28px', margin: 0 }}>{thread.title}</h1>
            {thread.isClosed && (
              <span style={{
                fontSize: '11px',
                fontWeight: 700,
                color: 'var(--on-error-container)',
                backgroundColor: 'var(--error-container)',
                padding: '4px 10px',
                borderRadius: 'var(--radius-sm)',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                flexShrink: 0,
              }}>🔒 Closed</span>
            )}
          </div>
          {role === 'MODERATOR' && (
            <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
              <button
                className="btn-secondary"
                style={{ padding: '6px 14px', fontSize: '12px' }}
                onClick={handleCloseToggle}
              >
                {thread.isClosed ? '🔓 Reopen' : '🔒 Close'}
              </button>
              <button
                style={{
                  padding: '6px 14px',
                  fontSize: '12px',
                  backgroundColor: 'var(--error)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontFamily: 'inherit',
                }}
                onClick={handleDelete}
              >
                🗑 Delete
              </button>
            </div>
          )}
        </div>
        <div style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px', paddingBottom: '16px', borderBottom: '1px solid var(--outline-variant)' }}>
          Initiated by <span style={{ color: 'var(--primary-container)' }}>{thread.author?.fullName || 'Unknown'}</span> • {new Date(thread.createdAt).toLocaleString()}
        </div>
        <div style={{ whiteSpace: 'pre-wrap', lineHeight: '1.6', fontSize: '16px' }}>
          {thread.body}
        </div>
      </div>

      <h3 style={{ fontSize: '18px', color: 'var(--text-secondary)', marginBottom: '24px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        RESPONSES ({thread.answers?.length || 0})
      </h3>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '40px' }}>
        {thread.answers?.map((ans) => {
          const isVerified = ans.isVerified;
          const isElder = ans.author?.role === 'ELDER' || ans.author?.role === 'MODERATOR';
          
          return (
            <div key={ans.id} className="glass-panel" style={{ 
              padding: '24px',
              borderLeft: isVerified ? '4px solid var(--secondary-container)' : '1px solid transparent',
              backgroundColor: isVerified ? 'rgba(87, 27, 193, 0.05)' : 'var(--surface-container-low)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ fontWeight: '600', color: isElder ? 'var(--secondary-container)' : 'var(--text-primary)' }}>
                    {ans.author?.fullName || 'Unknown'} {isElder && '(Elder)'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {new Date(ans.createdAt).toLocaleString()}
                  </div>
                </div>
                {isVerified && (
                  <div style={{ fontSize: '12px', color: 'var(--secondary-container)', fontWeight: 'bold', padding: '4px 8px', backgroundColor: 'rgba(87, 27, 193, 0.1)', borderRadius: '4px' }}>
                    VERIFIED ANSWER
                  </div>
                )}
              </div>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: '1.6' }}>
                {ans.body}
              </div>
            </div>
          );
        })}
      </div>

      {/* Reply form — hidden when thread is closed */}
      {thread.isClosed ? (
        <div className="glass-panel" style={{ padding: '24px', textAlign: 'center' }}>
          <div style={{ fontSize: '16px', marginBottom: '6px' }}>🔒</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
            This thread has been closed by a moderator. No further replies can be added.
          </div>
        </div>
      ) : (
        <div className="glass-panel" style={{ padding: '24px' }}>
          <h4 style={{ margin: '0 0 16px 0', fontSize: '14px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Transmit Response</h4>
          <form onSubmit={submitReply}>
            <textarea 
              value={reply}
              onChange={e => setReply(e.target.value)}
              className="input-minimal"
              style={{ 
                minHeight: '120px', 
                marginBottom: '16px', 
                resize: 'vertical',
                border: '1px solid var(--outline-variant)',
                padding: '16px',
                borderRadius: '8px'
              }}
              placeholder="Type your response here..."
              required
            />
            <button type="submit" className="btn-primary">SUBMIT RESPONSE</button>
          </form>
        </div>
      )}
    </div>
  );
}

