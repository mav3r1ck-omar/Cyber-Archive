"use client";
import React, { useEffect, useState } from 'react';

type Notice = {
  id: string;
  title: string;
  body: string;
  category?: string;
  createdAt: string;
  isCryptographicallyVerified?: boolean;
  author?: {
    fullName?: string;
    role?: string;
  };
};

export default function NoticesPage() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [role, setRole] = useState<string>('MEMBER');
  
  // Notice creation state
  const [showCreate, setShowCreate] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeCategory, setNoticeCategory] = useState('ACADEMIC');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeStatus, setNoticeStatus] = useState('');

  const fetchNotices = () => {
    fetch('/api/notices')
      .then(res => res.json())
      .then(data => setNotices(Array.isArray(data) ? data : []))
      .catch(console.error)
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchNotices();
    fetch('/api/auth/session')
      .then(res => res.json())
      .then(data => {
        if (data.user) setRole(data.user.role);
      })
      .catch(console.error);
  }, []);

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeStatus('Creating...');
    try {
      const res = await fetch('/api/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: noticeTitle, category: noticeCategory, body: noticeBody })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create notice');
      
      setNoticeStatus('Notice created and signed successfully!');
      setNoticeTitle('');
      setNoticeBody('');
      fetchNotices(); // Refresh list
      setTimeout(() => {
        setNoticeStatus('');
        setShowCreate(false);
      }, 2000);
    } catch (err: unknown) {
      setNoticeStatus('Error: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  return (
    <div>
      <header style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 style={{ fontSize: '28px', marginBottom: '4px' }}>Notices</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 }}>Cryptographically signed broadcast messages from administration.</p>
        </div>
        {(role === 'ALUMNI' || role === 'MODERATOR') && (
          <button 
            className="btn-primary" 
            onClick={() => setShowCreate(!showCreate)}
          >
            {showCreate ? 'Cancel' : 'Issue Notice'}
          </button>
        )}
      </header>

      {showCreate && (
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '32px', border: '1px solid var(--primary)' }}>
          <h2 style={{ fontSize: '18px', marginBottom: '20px' }}>Issue New Notice</h2>
          <form onSubmit={handleCreateNotice} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Title</label>
              <input type="text" className="input-base" required value={noticeTitle} onChange={e => setNoticeTitle(e.target.value)} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Category</label>
              <select className="input-base" value={noticeCategory} onChange={e => setNoticeCategory(e.target.value)}>
                <option value="ACADEMIC">Academic</option>
                <option value="CAREER">Career</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Body</label>
              <textarea className="input-base" style={{ minHeight: '140px' }} required value={noticeBody} onChange={e => setNoticeBody(e.target.value)} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <button type="submit" className="btn-primary">Sign & Broadcast Notice</button>
              {noticeStatus && (
                <span style={{ color: noticeStatus.includes('Error') ? 'var(--error)' : 'var(--success)', fontSize: '14px', fontWeight: 500 }}>{noticeStatus}</span>
              )}
            </div>
          </form>
        </div>
      )}

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0', gap: '16px' }}>
          <div className="spinner" />
          <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Loading notices...</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {notices.length === 0 ? (
            <div className="glass-panel" style={{ padding: '48px', textAlign: 'center' }}>
              <div style={{ fontSize: '32px', marginBottom: '12px' }}>📢</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>No notices have been posted yet.</div>
            </div>
          ) : notices.map(notice => (
            <div key={notice.id} className="glass-panel" style={{ padding: '24px', borderLeft: '3px solid var(--primary)' }}>
              <div className="responsive-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: '0 0 6px 0', fontSize: '18px' }}>{notice.title}</h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '13px', color: 'var(--text-tertiary)' }}>
                      By {notice.author?.fullName || 'System Admin'}
                    </span>
                    <span style={{ color: 'var(--border)' }}>·</span>
                    <span style={{ fontSize: '13px', color: 'var(--text-tertiary)' }}>
                      {new Date(notice.createdAt).toLocaleString()}
                    </span>
                    {notice.category && (
                      <>
                        <span style={{ color: 'var(--border)' }}>·</span>
                        <span className="badge badge-primary">{notice.category}</span>
                      </>
                    )}
                  </div>
                </div>
                <span className={`badge ${notice.isCryptographicallyVerified ? 'badge-success' : 'badge-warning'}`} style={{ flexShrink: 0 }}>
                  {notice.isCryptographicallyVerified ? '✓ Verified Signature' : '⚠ Unverified'}
                </span>
              </div>
              <div style={{
                padding: '16px 20px',
                backgroundColor: 'var(--surface-container-lowest)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-light)',
                whiteSpace: 'pre-wrap',
                lineHeight: '1.7',
                fontSize: '14px',
                color: 'var(--text-primary)',
              }}>
                {notice.body}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
