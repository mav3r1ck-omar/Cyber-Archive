"use client";
import React, { useEffect, useState } from 'react';

type ResourceListItem = {
  id: string;
  fileName: string;
  storagePath: string;
  courseCode: string;
  assessmentType?: string;
  mimeType?: string;
  fileSize?: number;
  status: string;
  uploader?: {
    fullName?: string;
    trustScore?: number;
  };
};

export default function ResourcesPage() {
  const [resources, setResources] = useState<ResourceListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');

  // Upload modal state
  const [showModal, setShowModal] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [semester, setSemester] = useState('Fall 2026');
  const [courseCode, setCourseCode] = useState('');
  const [assessmentType, setAssessmentType] = useState('EXAM');
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [instructorName, setInstructorName] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [actioningId, setActioningId] = useState<string | null>(null);

  const [role, setRole] = useState<string>('MEMBER');

  const fetchResources = () => {
    fetch('/api/resources')
      .then(res => res.json())
      .then(data => setResources(Array.isArray(data) ? data : []))
      .catch(console.error)
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchResources();
    fetch('/api/auth/session')
      .then(res => res.json())
      .then(data => {
        if (data.user) setRole(data.user.role);
      })
      .catch(console.error);
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) { setUploadStatus('Please select a file'); return; }

    setIsUploading(true);
    setUploadStatus('');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('semester', semester);
    formData.append('courseCode', courseCode);
    formData.append('assessmentType', assessmentType);
    formData.append('year', year);
    if (instructorName) formData.append('instructorName', instructorName);

    try {
      const res = await fetch('/api/resources', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setUploadStatus('Uploaded successfully!');
      setTimeout(() => { setShowModal(false); setUploadStatus(''); fetchResources(); }, 1000);
    } catch (err: unknown) {
      setUploadStatus('Error: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setIsUploading(false);
    }
  };

  const filteredResources = filter === 'ALL' ? resources : resources.filter(r => r.courseCode === filter);
  const categories = ['ALL', ...Array.from(new Set(resources.map(r => r.courseCode)))];

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  };

  return (
    <div>
      <header className="responsive-header" style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '28px', marginBottom: '4px' }}>Resources</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '14px', margin: 0 }}>Academic materials and past papers.</p>
        </div>
        {(role === 'MEMBER' || role === 'ELDER') && (
          <button className="btn-primary" onClick={() => setShowModal(true)}>
            + Upload File
          </button>
        )}
      </header>

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0', gap: '16px' }}>
          <div className="spinner" />
          <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Loading resources...</div>
        </div>
      ) : (
        <div className="responsive-grid-resources" style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: '24px' }}>
          {/* Filter Sidebar */}
          <div className="glass-panel" style={{ padding: '20px', height: 'fit-content', position: 'sticky', top: '32px' }}>
            <h3 style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginBottom: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Filter by Module</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {categories.map(cat => (
                <button 
                  key={cat}
                  onClick={() => setFilter(cat)}
                  style={{
                    textAlign: 'left',
                    padding: '8px 12px',
                    backgroundColor: filter === cat ? 'var(--primary-subtle)' : 'transparent',
                    color: filter === cat ? 'var(--primary)' : 'var(--text-secondary)',
                    border: 'none',
                    borderRadius: 'var(--radius-sm)',
                    fontWeight: filter === cat ? 600 : 400,
                    fontSize: '13px',
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)',
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Resources Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '16px', alignContent: 'start' }}>
            {filteredResources.length === 0 ? (
              <div style={{ gridColumn: '1 / -1' }} className="glass-panel">
                <div style={{ padding: '48px', textAlign: 'center' }}>
                  <div style={{ fontSize: '32px', marginBottom: '12px' }}>📁</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>No resources found in this category.</div>
                </div>
              </div>
            ) : filteredResources.map(resource => (
              <div key={resource.id} className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                  <div style={{ 
                    width: '40px', height: '40px', 
                    backgroundColor: 'var(--primary-subtle)', 
                    borderRadius: 'var(--radius-sm)', 
                    display: 'flex', justifyContent: 'center', alignItems: 'center',
                    color: 'var(--primary)', fontSize: '18px',
                  }}>
                    {resource.mimeType?.includes('pdf') ? '📄' : '📁'}
                  </div>
                  <span className={`badge ${resource.status === 'APPROVED' ? 'badge-success' : 'badge-warning'}`}>
                    {resource.status === 'APPROVED' ? '✓ Verified' : 'Pending'}
                  </span>
                </div>
                
                <h3 style={{ margin: '0 0 6px 0', fontSize: '15px', fontWeight: 600 }}>{resource.fileName}</h3>
                <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginBottom: '16px', flex: 1, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <div>Module: {resource.courseCode}</div>
                  <div>By: {resource.uploader?.fullName || 'Unknown'}</div>
                  {resource.fileSize ? <div>Size: {formatFileSize(resource.fileSize)}</div> : null}
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button 
                    className="btn-secondary" 
                    style={{ width: '100%', padding: '8px 16px', fontSize: '13px' }}
                    onClick={async () => {
                      try {
                        const res = await fetch(`/api/resources/${resource.id}/download`);
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error);
                        window.open(data.signedUrl, '_blank');
                      } catch (err: unknown) {
                        alert('Download failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
                      }
                    }}
                    disabled={resource.status !== 'APPROVED' && role !== 'MODERATOR'}
                  >
                    Download
                  </button>
                  
                  {role === 'MODERATOR' && resource.status === 'PENDING' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px' }}>
                      <button 
                        className="btn-primary" 
                        style={{ padding: '6px', fontSize: '12px' }}
                        disabled={actioningId === resource.id}
                        onClick={async () => {
                          if (!confirm('Approve this resource?')) return;
                          setActioningId(resource.id);
                          try {
                            const res = await fetch(`/api/resources/${resource.id}/review`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ status: 'APPROVED', reviewNote: 'Approved by moderator' })
                            });
                            if (res.ok) fetchResources();
                            else alert('Failed to approve');
                          } catch (e) { console.error(e); }
                          finally { setActioningId(null); }
                        }}
                      >
                        {actioningId === resource.id ? '...' : '✓'}
                      </button>
                      <button 
                        className="btn-secondary" 
                        style={{ padding: '6px', fontSize: '12px', color: 'var(--error)' }}
                        disabled={actioningId === resource.id}
                        onClick={async () => {
                          if (!confirm('Reject this resource?')) return;
                          setActioningId(resource.id);
                          try {
                            const res = await fetch(`/api/resources/${resource.id}/review`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ status: 'REJECTED', reviewNote: 'Rejected by moderator' })
                            });
                            if (res.ok) fetchResources();
                            else alert('Failed to reject');
                          } catch (e) { console.error(e); }
                          finally { setActioningId(null); }
                        }}
                      >
                        {actioningId === resource.id ? '...' : '✗'}
                      </button>
                      <button 
                        className="btn-secondary" 
                        style={{ padding: '6px', fontSize: '12px', color: 'var(--warning)' }}
                        disabled={actioningId === resource.id}
                        onClick={async () => {
                          if (!confirm('Quarantine this resource?')) return;
                          setActioningId(resource.id);
                          try {
                            const res = await fetch(`/api/resources/${resource.id}/review`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ status: 'QUARANTINED', reviewNote: 'Quarantined due to malware suspicion' })
                            });
                            if (res.ok) fetchResources();
                            else alert('Failed to quarantine');
                          } catch (e) { console.error(e); }
                          finally { setActioningId(null); }
                        }}
                        title="Quarantine"
                      >
                        {actioningId === resource.id ? '...' : '☣'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '480px' }}>
            <h3 style={{ marginBottom: '20px', fontSize: '18px' }}>Upload Resource</h3>
            <form onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>File</label>
                <input type="file" className="input-base" required onChange={e => setFile(e.target.files?.[0] || null)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Course Code</label>
                  <input type="text" className="input-base" placeholder="COMP101" required value={courseCode} onChange={e => setCourseCode(e.target.value)} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Semester</label>
                  <input type="text" className="input-base" required value={semester} onChange={e => setSemester(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Assessment Type</label>
                  <select className="input-base" value={assessmentType} onChange={e => setAssessmentType(e.target.value)}>
                    <option value="EXAM">Exam</option>
                    <option value="ASSIGNMENT">Assignment</option>
                    <option value="NOTES">Notes</option>
                    <option value="SLIDES">Slides</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Year</label>
                  <input type="text" className="input-base" required value={year} onChange={e => setYear(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>Instructor (optional)</label>
                <input type="text" className="input-base" value={instructorName} onChange={e => setInstructorName(e.target.value)} />
              </div>
              {uploadStatus && (
                <div style={{ color: uploadStatus.includes('Error') ? 'var(--error)' : 'var(--success)', fontSize: '14px', fontWeight: 500 }}>{uploadStatus}</div>
              )}
              <div style={{ display: 'flex', gap: '12px', marginTop: '8px' }}>
                <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => setShowModal(false)} disabled={isUploading}>Cancel</button>
                <button type="submit" className="btn-primary" style={{ flex: 1 }} disabled={isUploading}>
                  {isUploading ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
