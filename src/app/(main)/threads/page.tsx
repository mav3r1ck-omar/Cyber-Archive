"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';

type ThreadListItem = {
  id: string;
  title: string;
  courseCode?: string;
  createdAt: string;
  author?: {
    fullName?: string;
  };
  _count?: {
    answers?: number;
  };
  hasVerifiedAnswer?: boolean;
  isClosed?: boolean;
};

export default function ThreadsPage() {
  const [threads, setThreads] = useState<ThreadListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [topic, setTopic] = useState('');
  const [threadStatus, setThreadStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [role, setRole] = useState<string>('MEMBER');

  const fetchThreads = () => {
    fetch('/api/threads')
      .then(res => res.json())
      .then(data => setThreads(Array.isArray(data) ? data : []))
      .catch(console.error)
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchThreads();
    fetch('/api/auth/session')
      .then(res => res.json())
      .then(data => {
        if (data.user) setRole(data.user.role);
      })
      .catch(console.error);
  }, []);

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setThreadStatus('');

    try {
      const res = await fetch('/api/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, body, courseCode, topic }),
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error || 'Failed to create thread');

      setThreadStatus('Thread created successfully!');
      setTimeout(() => {
        setShowModal(false);
        setThreadStatus('');
        setTitle('');
        setBody('');
        setCourseCode('');
        setTopic('');
        fetchThreads();
      }, 1000);
    } catch (err: unknown) {
      setThreadStatus('Error: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredThreads = threads.filter(t => t.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <div>
      <header className="responsive-header" style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '28px', marginBottom: '4px' }}>Discussion Threads</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 }}>Ask questions and collaborate with peers.</p>
        </div>
        {(role === 'MEMBER' || role === 'ELDER') && (
          <button className="btn-primary" onClick={() => setShowModal(true)}>
            + New Thread
          </button>
        )}
      </header>

      {/* Search */}
      <div className="glass-panel" style={{ padding: '12px 20px', marginBottom: '24px' }}>
        <input 
          type="text" 
          className="input-minimal" 
          placeholder="Search threads..." 
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ fontSize: '14px', padding: '8px 0' }}
        />
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0', gap: '16px' }}>
          <div className="spinner" />
          <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Loading threads...</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {filteredThreads.length === 0 ? (
            <div className="glass-panel" style={{ padding: '48px', textAlign: 'center' }}>
              <div style={{ fontSize: '32px', marginBottom: '12px' }}>💬</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>No threads found.</div>
            </div>
          ) : filteredThreads.map(thread => (
            <Link key={thread.id} href={`/threads/${thread.id}`} className="glass-card" style={{ 
              display: 'flex', 
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '20px 24px', 
              textDecoration: 'none',
            }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{thread.title}</h2>
                  {thread.isClosed && <span style={{ fontSize: '10px', backgroundColor: 'var(--error-container)', color: 'var(--on-error-container)', padding: '2px 6px', borderRadius: '4px', fontWeight: 700 }}>CLOSED</span>}
                  {thread.hasVerifiedAnswer && <span className="badge badge-success">✓ Answered</span>}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span>{thread.author?.fullName || 'Unknown'}</span>
                  <span>·</span>
                  <span>{new Date(thread.createdAt).toLocaleDateString()}</span>
                  {thread.courseCode && (
                    <>
                      <span>·</span>
                      <span className="badge badge-primary">{thread.courseCode}</span>
                    </>
                  )}
                </div>
              </div>
              <div style={{ textAlign: 'center', marginLeft: '20px', flexShrink: 0 }}>
                <div style={{ fontSize: '20px', color: 'var(--primary)', fontWeight: 700 }}>{thread._count?.answers || 0}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: 500 }}>replies</div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Create Thread Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '560px' }}>
            <h3 style={{ marginBottom: '20px', fontSize: '18px' }}>New Thread</h3>
            <form onSubmit={handleCreateThread} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Title</label>
                <input type="text" className="input-base" required value={title} onChange={e => setTitle(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Course Code</label>
                  <input type="text" className="input-base" placeholder="e.g. COMP202" required value={courseCode} onChange={e => setCourseCode(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Topic (optional)</label>
                  <input type="text" className="input-base" value={topic} onChange={e => setTopic(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Message</label>
                <textarea className="input-base" style={{ minHeight: '120px' }} required value={body} onChange={e => setBody(e.target.value)} />
              </div>
              {threadStatus && (
                <div style={{ color: threadStatus.includes('Error') ? 'var(--error)' : 'var(--success)', fontSize: '14px', fontWeight: 500 }}>{threadStatus}</div>
              )}
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => setShowModal(false)} disabled={isSubmitting}>Cancel</button>
                <button type="submit" className="btn-primary" style={{ flex: 1 }} disabled={isSubmitting}>
                  {isSubmitting ? 'Creating...' : 'Create Thread'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
