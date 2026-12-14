import React, { useState } from 'react';

const CLONE_OPTION_ITEMS = [
    {
        key: 'sections',
        label: 'Sections',
        description: 'Section names and steel ratios (%)',
    },
    {
        key: 'section_limits',
        label: 'Section Limits',
        description: 'Start DMI and End DMI boundaries (resets to 0 if unchecked)',
        indent: true,
    },
    {
        key: 'survey_days',
        label: 'Survey Days',
        description: 'Day names, dates, and display order',
    },
    {
        key: 'cracks',
        label: 'Crack Data',
        description: 'Recorded crack DMI distances (requires Survey Days)',
        indent: true,
    },
    {
        key: 'colors',
        label: 'Colors',
        description: 'Custom colors for sections, survey days, and temperature line',
    },
    {
        key: 'temperature_data',
        label: 'Temperature Data',
        description: 'Uploaded temperature dataset and file summary',
    },
    {
        key: 'chart_settings',
        label: 'Chart & Axis Settings',
        description: 'Spacing/tick modes, Y-axis bounds, and temperature overlay settings',
    },
];

const DEFAULT_CLONE_OPTIONS = CLONE_OPTION_ITEMS.reduce((acc, item) => {
    acc[item.key] = true;
    return acc;
}, {});

const ProjectSelection = ({ projects, isLoading, onSelectProject, onCreateProject, onUpdateProject, onDeleteProject, onDuplicateProject }) => {
    const [newProjectName, setNewProjectName] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [editingProject, setEditingProject] = useState(null);
    const [editName, setEditName] = useState('');
    const [deletingProject, setDeletingProject] = useState(null);
    const [deleteConfirm, setDeleteConfirm] = useState('');
    const [cloningProject, setCloningProject] = useState(null);
    const [cloneName, setCloneName] = useState('');
    const [cloneOptions, setCloneOptions] = useState(DEFAULT_CLONE_OPTIONS);
    const [isCloning, setIsCloning] = useState(false);
    const [cloneError, setCloneError] = useState('');

    const openCloneModal = (project) => {
        setCloningProject(project);
        setCloneName(`${project.name} (Copy)`);
        setCloneOptions({ ...DEFAULT_CLONE_OPTIONS });
        setCloneError('');
    };

    const toggleCloneOption = (key) => {
        if (isCloning) return;
        setCloneOptions(prev => {
            const nextValue = !prev[key];
            const next = { ...prev, [key]: nextValue };
            if (key === 'sections' && !nextValue) {
                next.section_limits = false;
            } else if (key === 'section_limits' && nextValue) {
                next.sections = true;
            } else if (key === 'survey_days' && !nextValue) {
                next.cracks = false;
            } else if (key === 'cracks' && nextValue) {
                next.survey_days = true;
            }
            return next;
        });
    };

    const selectedCloneCount = CLONE_OPTION_ITEMS.filter(item => cloneOptions[item.key]).length;
    const allCloneSelected = selectedCloneCount === CLONE_OPTION_ITEMS.length;

    const handleToggleSelectAll = () => {
        if (isCloning) return;
        const target = !allCloneSelected;
        const next = {};
        for (const item of CLONE_OPTION_ITEMS) {
            next[item.key] = target;
        }
        setCloneOptions(next);
    };

    const handleCloneSubmit = async (e) => {
        e.preventDefault();
        if (!cloningProject || isCloning || !cloneName.trim()) return;
        setIsCloning(true);
        setCloneError('');
        try {
            await onDuplicateProject(cloningProject.id, {
                name: cloneName.trim(),
                ...cloneOptions
            });
            setCloningProject(null);
        } catch (err) {
            setCloneError(err?.message || 'Failed to clone project. Please try again.');
        } finally {
            setIsCloning(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (newProjectName.trim()) {
            onCreateProject(newProjectName.trim());
            setNewProjectName('');
            setIsCreating(false);
        }
    };

    const handleEditSubmit = (e) => {
        e.preventDefault();
        if (editName.trim() && editingProject) {
            onUpdateProject(editingProject.id, editName.trim());
            setEditingProject(null);
            setEditName('');
        }
    };

    const handleDeleteConfirm = (e) => {
        e.preventDefault();
        if (deleteConfirm === 'DELETE' && deletingProject) {
            onDeleteProject(deletingProject.id);
            setDeletingProject(null);
            setDeleteConfirm('');
        }
    };

    return (
        <div style={{
            minHeight: '100vh',
            background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem'
        }}>
            <div style={{ maxWidth: '900px', width: '100%' }}>
                <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
                    <h1 style={{ fontSize: '2.5rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
                        Crack Survey Manager
                    </h1>
                    <p style={{ color: '#64748b', fontSize: '1.1rem' }}>
                        Select a project to begin analysis or manage your projects.
                    </p>
                </div>

                {isLoading ? (
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', marginBottom: '2rem', color: '#64748b' }}>
                            <div className="ps-spinner"></div>
                            <span style={{ fontSize: '0.95rem', fontWeight: 500 }}>Loading your projects…</span>
                        </div>
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                            gap: '1.5rem',
                            marginBottom: '3rem'
                        }}>
                            {[0, 1, 2].map(i => (
                                <div key={i} className="skeleton-card" style={{
                                    background: '#ffffff',
                                    borderRadius: '16px',
                                    padding: '1.5rem',
                                    border: '1px solid #e2e8f0',
                                    minHeight: '200px',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.75rem'
                                }}>
                                    <div className="skeleton-shimmer" style={{ width: '40px', height: '40px', borderRadius: '10px' }}></div>
                                    <div className="skeleton-shimmer" style={{ width: '70%', height: '20px', borderRadius: '6px', marginTop: '0.5rem' }}></div>
                                    <div className="skeleton-shimmer" style={{ width: '45%', height: '14px', borderRadius: '6px' }}></div>
                                    <div style={{ flex: 1 }}></div>
                                    <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '1rem', display: 'flex', gap: '0.5rem' }}>
                                        <div className="skeleton-shimmer" style={{ width: '28px', height: '28px', borderRadius: '6px' }}></div>
                                        <div className="skeleton-shimmer" style={{ width: '28px', height: '28px', borderRadius: '6px' }}></div>
                                        <div className="skeleton-shimmer" style={{ width: '28px', height: '28px', borderRadius: '6px' }}></div>
                                        <div style={{ flex: 1 }}></div>
                                        <div className="skeleton-shimmer" style={{ width: '64px', height: '28px', borderRadius: '6px' }}></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                        gap: '1.5rem',
                        marginBottom: '3rem'
                    }}>
                        {Array.isArray(projects) && projects.map(project => (
                            <div
                                key={project.id}
                                className="project-card"
                                style={{
                                    background: '#ffffff',
                                    borderRadius: '16px',
                                    padding: '1.5rem',
                                    cursor: 'default',
                                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                    border: '1px solid #e2e8f0',
                                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    minHeight: '200px',
                                    position: 'relative'
                                }}
                            >
                                <div onClick={() => onSelectProject(project)} style={{ cursor: 'pointer' }}>
                                    <div style={{
                                        width: '40px',
                                        height: '40px',
                                        background: '#eff6ff',
                                        borderRadius: '10px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#2563eb',
                                        marginBottom: '1rem'
                                    }}>
                                        <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                        </svg>
                                    </div>
                                    <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.25rem' }}>
                                        {project.name}
                                    </h3>
                                    <p style={{ fontSize: '0.875rem', color: '#94a3b8' }}>
                                        Created {new Date(project.created_at).toLocaleDateString()}
                                    </p>
                                </div>

                                <div style={{
                                    display: 'flex',
                                    gap: '0.5rem',
                                    marginTop: '1.5rem',
                                    paddingTop: '1rem',
                                    borderTop: '1px solid #f1f5f9'
                                }}>
                                    <button
                                        onClick={() => { setEditingProject(project); setEditName(project.name); }}
                                        title="Rename"
                                        style={{ background: 'none', border: 'none', padding: '5px', cursor: 'pointer', color: '#64748b' }}
                                    >
                                        ✏️
                                    </button>
                                    <button
                                        onClick={() => openCloneModal(project)}
                                        title="Clone / Duplicate"
                                        style={{ background: 'none', border: 'none', padding: '5px', cursor: 'pointer', color: '#64748b' }}
                                    >
                                        👯
                                    </button>
                                    <button
                                        onClick={() => setDeletingProject(project)}
                                        title="Delete"
                                        style={{ background: 'none', border: 'none', padding: '5px', cursor: 'pointer', color: '#ef4444' }}
                                    >
                                        🗑️
                                    </button>
                                    <div style={{ flex: 1 }}></div>
                                    <button
                                        onClick={() => onSelectProject(project)}
                                        style={{
                                            background: '#2563eb',
                                            color: '#fff',
                                            border: 'none',
                                            borderRadius: '6px',
                                            padding: '4px 10px',
                                            fontSize: '0.8rem',
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Open →
                                    </button>
                                </div>
                            </div>
                        ))}

                        <div
                            onClick={() => setIsCreating(true)}
                            style={{
                                background: 'rgba(255, 255, 255, 0.5)',
                                borderRadius: '16px',
                                padding: '1.5rem',
                                cursor: 'pointer',
                                transition: 'all 0.3s ease',
                                border: '2px dashed #cbd5e1',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                minHeight: '200px',
                                color: '#64748b'
                            }}
                            className="add-project-card"
                        >
                            <div style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '50%',
                                background: '#f1f5f9',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '0.75rem',
                                fontSize: '1.5rem'
                            }}>+</div>
                            <span style={{ fontWeight: 600 }}>Create New Project</span>
                        </div>
                    </div>
                )}

                {isCreating && (
                    <Modal title="New Project" onClose={() => setIsCreating(false)}>
                        <form onSubmit={handleSubmit}>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#64748b', marginBottom: '0.5rem' }}>
                                    Project Name
                                </label>
                                <input
                                    autoFocus
                                    type="text"
                                    value={newProjectName}
                                    onChange={(e) => setNewProjectName(e.target.value)}
                                    placeholder="e.g. Huntsville 15"
                                    style={inputStyle}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button type="button" onClick={() => setIsCreating(false)} style={secondaryButtonStyle}>Cancel</button>
                                <button type="submit" style={primaryButtonStyle}>Create Project</button>
                            </div>
                        </form>
                    </Modal>
                )}

                {editingProject && (
                    <Modal title="Rename Project" onClose={() => setEditingProject(null)}>
                        <form onSubmit={handleEditSubmit}>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#64748b', marginBottom: '0.5rem' }}>
                                    New Name
                                </label>
                                <input
                                    autoFocus
                                    type="text"
                                    value={editName}
                                    onChange={(e) => setEditName(e.target.value)}
                                    style={inputStyle}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button type="button" onClick={() => setEditingProject(null)} style={secondaryButtonStyle}>Cancel</button>
                                <button type="submit" style={primaryButtonStyle}>Update Name</button>
                            </div>
                        </form>
                    </Modal>
                )}

                {deletingProject && (
                    <Modal title="Delete Project" onClose={() => setDeletingProject(null)}>
                        <div style={{ marginBottom: '1.5rem', color: '#475569' }}>
                            <p>Are you absolutely sure you want to delete <strong>{deletingProject.name}</strong>?</p>
                            <p style={{ fontSize: '0.875rem', color: '#ef4444', marginTop: '0.5rem' }}>
                                This will permanently remove all sections, survey days, and crack records for this project. This cannot be undone.
                            </p>
                        </div>
                        <form onSubmit={handleDeleteConfirm}>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#64748b', marginBottom: '0.5rem' }}>
                                    Type <strong>DELETE</strong> to confirm
                                </label>
                                <input
                                    autoFocus
                                    type="text"
                                    value={deleteConfirm}
                                    onChange={(e) => setDeleteConfirm(e.target.value)}
                                    placeholder="DELETE"
                                    style={{ ...inputStyle, borderColor: deleteConfirm === 'DELETE' ? '#ef4444' : '#e2e8f0' }}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button type="button" onClick={() => setDeletingProject(null)} style={secondaryButtonStyle}>Cancel</button>
                                    <button
                                    type="submit"
                                    disabled={deleteConfirm !== 'DELETE'}
                                    style={{ ...primaryButtonStyle, background: deleteConfirm === 'DELETE' ? '#ef4444' : '#fee2e2', color: deleteConfirm === 'DELETE' ? '#fff' : '#ef4444', cursor: deleteConfirm === 'DELETE' ? 'pointer' : 'not-allowed' }}
                                >
                                    Permanently Delete
                                </button>
                            </div>
                        </form>
                    </Modal>
                )}

                {cloningProject && (
                    <Modal
                        title="Clone Project"
                        maxWidth="520px"
                        onClose={isCloning ? undefined : () => setCloningProject(null)}
                    >
                        <form onSubmit={handleCloneSubmit}>
                            <p style={{ fontSize: '0.875rem', color: '#64748b', marginTop: '-0.75rem', marginBottom: '1.25rem' }}>
                                Copying from <strong style={{ color: '#1e293b' }}>{cloningProject.name}</strong>. Choose what you want to bring into the new project.
                            </p>

                            <div style={{ marginBottom: '1.25rem' }}>
                                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', marginBottom: '0.4rem' }}>
                                    New Project Name
                                </label>
                                <input
                                    autoFocus
                                    type="text"
                                    maxLength={200}
                                    disabled={isCloning}
                                    value={cloneName}
                                    onChange={(e) => setCloneName(e.target.value)}
                                    placeholder="e.g. Huntsville 15 (Copy)"
                                    style={inputStyle}
                                />
                            </div>

                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '0.65rem'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                        What to Copy
                                    </span>
                                    <span style={{
                                        fontSize: '0.75rem',
                                        fontWeight: 600,
                                        color: '#2563eb',
                                        background: '#eff6ff',
                                        padding: '0.15rem 0.5rem',
                                        borderRadius: '999px'
                                    }}>
                                        {selectedCloneCount} / {CLONE_OPTION_ITEMS.length}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    disabled={isCloning}
                                    onClick={handleToggleSelectAll}
                                    style={{
                                        background: 'transparent',
                                        border: '1px solid #cbd5e1',
                                        color: '#2563eb',
                                        padding: '0.25rem 0.65rem',
                                        borderRadius: '6px',
                                        fontSize: '0.78rem',
                                        fontWeight: 600,
                                        cursor: isCloning ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    {allCloneSelected ? 'Deselect All' : 'Select All'}
                                </button>
                            </div>

                            <div style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.45rem',
                                maxHeight: '320px',
                                overflowY: 'auto',
                                paddingRight: '0.2rem',
                                marginBottom: '1.25rem'
                            }}>
                                {CLONE_OPTION_ITEMS.map((item) => {
                                    const checked = Boolean(cloneOptions[item.key]);
                                    return (
                                        <label
                                            key={item.key}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'flex-start',
                                                gap: '0.65rem',
                                                marginLeft: item.indent ? '1.35rem' : '0',
                                                padding: '0.6rem 0.75rem',
                                                borderRadius: '10px',
                                                border: `1px solid ${checked ? '#bfdbfe' : '#e2e8f0'}`,
                                                background: checked ? '#f8fafc' : '#ffffff',
                                                cursor: isCloning ? 'not-allowed' : 'pointer',
                                                textTransform: 'none',
                                                letterSpacing: 'normal',
                                                marginBottom: 0,
                                                transition: 'border-color 0.15s, background 0.15s'
                                            }}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                disabled={isCloning}
                                                onChange={() => toggleCloneOption(item.key)}
                                                style={{
                                                    width: '17px',
                                                    height: '17px',
                                                    padding: 0,
                                                    margin: '2px 0 0 0',
                                                    flexShrink: 0,
                                                    cursor: isCloning ? 'not-allowed' : 'pointer',
                                                    accentColor: '#2563eb'
                                                }}
                                            />
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                                                <span style={{
                                                    fontSize: '0.9rem',
                                                    fontWeight: 600,
                                                    color: checked ? '#0f172a' : '#475569'
                                                }}>
                                                    {item.indent ? '↳ ' : ''}{item.label}
                                                </span>
                                                <span style={{
                                                    fontSize: '0.78rem',
                                                    fontWeight: 400,
                                                    color: '#64748b',
                                                    lineHeight: 1.35
                                                }}>
                                                    {item.description}
                                                </span>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>

                            {cloneError && (
                                <div style={{
                                    background: '#fef2f2',
                                    border: '1px solid #fecaca',
                                    color: '#b91c1c',
                                    padding: '0.6rem 0.75rem',
                                    borderRadius: '8px',
                                    fontSize: '0.85rem',
                                    marginBottom: '1rem'
                                }}>
                                    {cloneError}
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button
                                    type="button"
                                    disabled={isCloning}
                                    onClick={() => setCloningProject(null)}
                                    style={secondaryButtonStyle}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isCloning || !cloneName.trim()}
                                    style={{
                                        ...primaryButtonStyle,
                                        opacity: (isCloning || !cloneName.trim()) ? 0.65 : 1,
                                        cursor: (isCloning || !cloneName.trim()) ? 'not-allowed' : 'pointer'
                                    }}
                                >
                                    {isCloning ? 'Cloning...' : 'Clone Project'}
                                </button>
                            </div>
                        </form>
                    </Modal>
                )}
            </div>
            <style>
                {`
                .project-card:hover {
                    transform: translateY(-4px);
                    border-color: #2563eb;
                    box-shadow: 0 10px 15px -3px rgba(37, 99, 235, 0.1);
                }
                .add-project-card:hover {
                    background: #fff;
                    border-color: #2563eb;
                    color: #2563eb;
                }
                @keyframes shimmer {
                    0% { background-position: -400px 0; }
                    100% { background-position: 400px 0; }
                }
                .skeleton-shimmer {
                    background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
                    background-size: 800px 100%;
                    animation: shimmer 1.4s infinite linear;
                }
                @keyframes spin {
                    to { transform: rotate(360deg); }
                }
                .ps-spinner {
                    width: 20px;
                    height: 20px;
                    border: 3px solid #e2e8f0;
                    border-top-color: #2563eb;
                    border-radius: 50%;
                    animation: spin 0.7s linear infinite;
                    flex-shrink: 0;
                }
                `}
            </style>
        </div>
    );
};

const Modal = ({ title, children, onClose, maxWidth = '400px' }) => (
    <div style={{
        position: 'fixed',
        top: 0, left: 0, right: 0, bottom: 0,
        background: 'rgba(15, 23, 42, 0.4)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        zIndex: 1000
    }}>
        <div style={{
            background: '#fff',
            padding: '2rem',
            borderRadius: '20px',
            width: '100%',
            maxWidth,
            maxHeight: '90vh',
            overflowY: 'auto',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>{title}</h3>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                        style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#64748b',
                            fontSize: '1.35rem',
                            lineHeight: 1,
                            padding: '0.2rem 0.45rem',
                            cursor: 'pointer'
                        }}
                    >
                        ×
                    </button>
                )}
            </div>
            {children}
        </div>
    </div>
);

const inputStyle = {
    width: '100%',
    padding: '0.75rem 1rem',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    fontSize: '1rem',
    outline: 'none'
};

const primaryButtonStyle = {
    flex: 1,
    padding: '0.75rem',
    borderRadius: '8px',
    border: 'none',
    background: '#2563eb',
    color: '#fff',
    fontWeight: 600,
    cursor: 'pointer'
};

const secondaryButtonStyle = {
    flex: 1,
    padding: '0.75rem',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    background: '#7a1919ff', // Preserving user's experimental red color for cancel
    color: '#fff',
    fontWeight: 600,
    cursor: 'pointer'
};

export default ProjectSelection;
