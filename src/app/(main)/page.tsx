"use client";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';

type NoticeSummary = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
};

type ThreadSummary = {
  id: string;
  title: string;
  author?: {
    fullName?: string;
  };
  _count?: {
    answers?: number;
  };
};

type ResourceSummary = {
  id: string;
  fileName: string;
  courseCode: string;
  mimeType: string;
  status: string;
};

export default function Dashboard() {
  const [notices, setNotices] = useState<NoticeSummary[]>([]);
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [resources, setResources] = useState<ResourceSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [role, setRole] = useState<string | null>(null);
  const [trustScore, setTrustScore] = useState<number>(0);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [noticesRes, threadsRes, resourcesRes, sessionRes] = await Promise.all([
          fetch('/api/notices?limit=3'),
          fetch('/api/threads?limit=3'),
          fetch('/api/resources?limit=3'),
          fetch('/api/auth/session')
        ]);
        
        if (noticesRes.ok) {
          const n = await noticesRes.json();
          setNotices(Array.isArray(n) ? n : []);
        }
        if (threadsRes.ok) {
          const t = await threadsRes.json();
          setThreads(Array.isArray(t) ? t : []);
        }
        if (resourcesRes.ok) {
          const r = await resourcesRes.json();
          setResources(Array.isArray(r) ? r : []);
        }
        if (sessionRes.ok) {
          const s = await sessionRes.json();
          if (s.user) {
            setRole(s.user.role);
            setTrustScore(s.user.trustScore || 0);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchData();
  }, []);

  return (
    <div>
      {/* Header */}
      <header className="responsive-header" style={{ marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '28px', marginBottom: '4px' }}>Dashboard</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 }}>Overview of recent activity across the platform.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          {(role === 'MEMBER' || role === 'ELDER') && (
            <div className="badge badge-primary" style={{ padding: '6px 14px', fontSize: '13px' }}>
              <span>⭐ Trust Level: {trustScore}</span>
            </div>
          )}
        </div>
      </header>

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0', gap: '16px' }}>
          <div className="spinner" />
          <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Loading dashboard...</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Notices — Full Width */}
          <div className="glass-panel" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>📢</span> Recent Notices
              </h2>
              <Link href="/notices" style={{ color: 'var(--primary)', fontSize: '13px', fontWeight: 600 }}>View all →</Link>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {notices.length === 0 ? (
                <div style={{ color: 'var(--text-tertiary)', fontSize: '14px', padding: '20px 0', textAlign: 'center' }}>No notices posted yet.</div>
              ) : notices.map(notice => (
                <div key={notice.id} style={{ 
                  padding: '16px 20px', 
                  backgroundColor: 'var(--surface-container-lowest)',
                  borderLeft: '3px solid var(--primary)',
                  borderRadius: '0 var(--radius-sm) var(--radius-sm) 0',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>{notice.title}</h3>
                    <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', marginLeft: '16px' }}>{new Date(notice.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '13px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {notice.body}
                  </p>
                  <span className="badge badge-success" style={{ marginTop: '10px' }}>
                    ✓ Signed
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Two Column Grid */}
          <div className="responsive-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            {/* Threads Widget */}
            <div className="glass-panel" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 style={{ fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>💬</span> Active Threads
                </h2>
                <Link href="/threads" style={{ color: 'var(--primary)', fontSize: '13px', fontWeight: 600 }}>View →</Link>
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {threads.length === 0 ? (
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '14px', padding: '20px 0', textAlign: 'center' }}>No threads yet.</div>
                ) : threads.map(thread => (
                  <Link key={thread.id} href={`/threads/${thread.id}`} style={{ 
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '12px 16px', 
                    backgroundColor: 'var(--surface-container-lowest)', 
                    borderRadius: 'var(--radius-sm)',
                    transition: 'background var(--transition-fast)',
                    textDecoration: 'none',
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ margin: '0 0 2px 0', fontSize: '14px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{thread.title}</h3>
                      <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>{thread.author?.fullName || 'Unknown'}</div>
                    </div>
                    <span className="badge badge-primary" style={{ marginLeft: '12px', flexShrink: 0 }}>{thread._count?.answers || 0}</span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Resources Widget */}
            <div className="glass-panel" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 style={{ fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>📁</span> Recent Resources
                </h2>
                <Link href="/resources" style={{ color: 'var(--primary)', fontSize: '13px', fontWeight: 600 }}>View →</Link>
              </div>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {resources.length === 0 ? (
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '14px', padding: '20px 0', textAlign: 'center' }}>No resources uploaded yet.</div>
                ) : resources.map(resource => (
                  <div key={resource.id} style={{ 
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '12px 16px', 
                    backgroundColor: 'var(--surface-container-lowest)', 
                    borderRadius: 'var(--radius-sm)',
                  }}>
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ margin: '0 0 2px 0', fontSize: '14px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{resource.fileName}</h3>
                      <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>{resource.courseCode}</div>
                    </div>
                    <span className={`badge ${resource.status === 'APPROVED' ? 'badge-success' : 'badge-warning'}`} style={{ flexShrink: 0 }}>
                      {resource.status === 'APPROVED' ? '✓ Verified' : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
