"use client";
import React, { useEffect, useState } from 'react';

type AuditLog = {
  id: string;
  createdAt: string;
  action: string;
  userId?: string | null;
  resourceId?: string | null;
  ipAddress?: string | null;
  details?: string | null;
};

type User = {
  id: string;
  studentId: string;
  fullName: string;
  role: string;
  email: string;
  trustScore?: number;
};

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState('AUDIT');
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Promotion state
  const [promoteUserId, setPromoteUserId] = useState<string | null>(null);
  const [newRole, setNewRole] = useState('ALUMNI');
  const [password, setPassword] = useState('');
  const [promoteError, setPromoteError] = useState('');

  useEffect(() => {
    let isMounted = true;
    const loadData = async () => {
      setIsLoading(true);
      try {
        if (activeTab === 'AUDIT') {
          const res = await fetch('/api/audit');
          const data = await res.json();
          if (isMounted) setLogs(Array.isArray(data) ? data : []);
        } else if (activeTab === 'ROLES') {
          const res = await fetch('/api/users');
          const data = await res.json();
          if (isMounted) setUsers(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        console.error(error);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    loadData();
    return () => { isMounted = false; };
  }, [activeTab]);

  const handleTrustAction = async (userId: string, action: 'DECREMENT' | 'REVOKE') => {
    if (!confirm(`Are you sure you want to ${action.toLowerCase()} trust points for this user?`)) return;
    try {
      const res = await fetch(`/api/users/${userId}/trust`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      if (res.ok) {
        const uRes = await fetch('/api/users');
        const uData = await uRes.json();
        setUsers(Array.isArray(uData) ? uData : []);
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to update trust score');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handlePromote = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoteError('');
    if (!promoteUserId) return;
    
    try {
      const res = await fetch('/api/roles/promote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId: promoteUserId, newRole, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Promotion failed');
      
      alert('User promoted successfully');
      setPromoteUserId(null);
      setPassword('');
      
      const uRes = await fetch('/api/users');
      const uData = await uRes.json();
      setUsers(Array.isArray(uData) ? uData : []);
    } catch (err: unknown) {
      setPromoteError(err instanceof Error ? err.message : 'Unknown error');
    }
  };



  const getRoleBadgeClass = (role: string) => {
    switch (role) {
      case 'MODERATOR': return 'badge-error';
      case 'ELDER': return 'badge-warning';
      case 'ALUMNI': return 'badge-primary';
      default: return 'badge-success';
    }
  };

  const getActionBadgeClass = (action: string) => {
    if (action.includes('FAILED') || action.includes('QUARANTINED') || action.includes('ANOMALY')) return 'badge-error';
    if (action.includes('SUCCESS') || action.includes('UPLOAD') || action.includes('CREATE')) return 'badge-success';
    return 'badge-primary';
  };

  const tabs = ['AUDIT', 'ROLES'];

  return (
    <div>
      <header style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', marginBottom: '4px' }}>Administration</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 }}>System management and security controls.</p>
      </header>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '4px', marginBottom: '24px', borderBottom: '1px solid var(--border)', paddingBottom: '0' }}>
        {tabs.map(tab => (
          <button 
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '10px 20px',
              backgroundColor: 'transparent',
              color: activeTab === tab ? 'var(--primary)' : 'var(--text-secondary)',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid var(--primary)' : '2px solid transparent',
              fontWeight: activeTab === tab ? 600 : 500,
              fontSize: '14px',
              cursor: 'pointer',
              transition: 'all var(--transition-fast)',
              marginBottom: '-1px',
            }}
          >
            {tab === 'AUDIT' ? '📋 Audit Logs' : tab === 'ROLES' ? '👥 Roles' : '📢 Notices'}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="glass-panel" style={{ padding: '24px', minHeight: '400px' }}>
        {/* AUDIT TAB */}
        {activeTab === 'AUDIT' && (
          <div>
            <h2 style={{ fontSize: '16px', marginBottom: '20px' }}>Security Audit Logs</h2>
            {isLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px', gap: '12px' }}>
                <div className="spinner" /><span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Loading...</span>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)' }}>
                      {['Timestamp', 'Action', 'User ID', 'IP Address', 'Details'].map(h => (
                        <th key={h} style={{ padding: '12px 8px', color: 'var(--text-tertiary)', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {logs.length === 0 ? (
                      <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: 'var(--text-tertiary)' }}>No audit logs recorded.</td></tr>
                    ) : logs.map((log) => (
                      <tr key={log.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                        <td style={{ padding: '12px 8px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{new Date(log.createdAt).toLocaleString()}</td>
                        <td style={{ padding: '12px 8px' }}>
                          <span className={`badge ${getActionBadgeClass(log.action)}`}>{log.action}</span>
                        </td>
                        <td style={{ padding: '12px 8px', fontFamily: 'monospace', fontSize: '12px', color: 'var(--text-secondary)' }}>{log.userId ? log.userId.slice(0, 8) + '...' : 'SYSTEM'}</td>
                        <td style={{ padding: '12px 8px', color: 'var(--text-tertiary)', fontFamily: 'monospace', fontSize: '12px' }}>{log.ipAddress || '-'}</td>
                        <td style={{ padding: '12px 8px', color: 'var(--text-secondary)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.details || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        
        {/* ROLES TAB */}
        {activeTab === 'ROLES' && (
          <div>
            <h2 style={{ fontSize: '16px', marginBottom: '20px' }}>Role Management</h2>
            {isLoading ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px', gap: '12px' }}>
                <div className="spinner" /><span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Loading...</span>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)' }}>
                      {['Student ID', 'Name', 'Email', 'Role', 'Trust', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '12px 8px', color: 'var(--text-tertiary)', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(user => (
                      <tr key={user.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                        <td style={{ padding: '12px 8px', fontFamily: 'monospace', fontSize: '13px' }}>{user.studentId}</td>
                        <td style={{ padding: '12px 8px', fontWeight: 500 }}>{user.fullName}</td>
                        <td style={{ padding: '12px 8px', color: 'var(--text-secondary)' }}>{user.email}</td>
                        <td style={{ padding: '12px 8px' }}>
                          <span className={`badge ${getRoleBadgeClass(user.role)}`}>{user.role}</span>
                        </td>
                        <td style={{ padding: '12px 8px', fontWeight: 600 }}>
                          {user.trustScore ?? 0}
                        </td>
                        <td style={{ padding: '12px 8px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button 
                            className="btn-secondary" 
                            style={{ padding: '5px 12px', fontSize: '12px' }}
                            onClick={() => { setPromoteUserId(user.id); setPromoteError(''); }}
                          >
                            Promote
                          </button>
                          {(user.role === 'MEMBER' || user.role === 'ELDER') && (
                            <>
                              <button 
                                className="btn-secondary" 
                                style={{ padding: '5px 12px', fontSize: '12px' }}
                                onClick={() => handleTrustAction(user.id, 'DECREMENT')}
                              >
                                -1 Trust
                              </button>
                              <button 
                                className="btn-secondary" 
                                style={{ padding: '5px 12px', fontSize: '12px', color: 'var(--error)' }}
                                onClick={() => handleTrustAction(user.id, 'REVOKE')}
                              >
                                Revoke
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            
            {/* Promote Modal */}
            {promoteUserId && (
              <div className="modal-overlay">
                <div className="modal-content" style={{ maxWidth: '400px' }}>
                  <h3 style={{ marginBottom: '20px', fontSize: '18px' }}>Promote User</h3>
                  <form onSubmit={handlePromote} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>New Role</label>
                      <select className="input-base" value={newRole} onChange={e => setNewRole(e.target.value)}>
                        <option value="ALUMNI">ALUMNI</option>
                        <option value="MODERATOR">MODERATOR</option>
                        <option value="ELDER">ELDER</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Your Password (re-authenticate)</label>
                      <input type="password" className="input-base" required value={password} onChange={e => setPassword(e.target.value)} />
                    </div>
                    {promoteError && <div style={{ color: 'var(--error)', fontSize: '14px', fontWeight: 500 }}>{promoteError}</div>}
                    <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                      <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => setPromoteUserId(null)}>Cancel</button>
                      <button type="submit" className="btn-primary" style={{ flex: 1 }}>Confirm</button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
