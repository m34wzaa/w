import React, { useState, useEffect, useMemo, useCallback } from 'react';

const STORAGE_KEY = 'w:data:v2';

const TYPES = [
  { id: 'novel', label: 'Novel', icon: '📖' },
  { id: 'part', label: 'Part', icon: '📘' },
  { id: 'chapter', label: 'Chapter', icon: '📑' },
  { id: 'scene', label: 'Scene', icon: '🎬' },
  { id: 'short', label: 'Short story', icon: '📜' },
  { id: 'poem', label: 'Poem', icon: '🌸' },
  { id: 'note', label: 'Note', icon: '✏️' },
];

const FOLDER_KINDS = [
  { id: 'general', label: 'General', icon: '📁' },
  { id: 'novel', label: 'Novel', icon: '📚' },
  { id: 'series', label: 'Series', icon: '🗂️' },
  { id: 'poetry', label: 'Poetry', icon: '🌿' },
  { id: 'short', label: 'Short stories', icon: '🍂' },
  { id: 'collection', label: 'Collection', icon: '📦' },
  { id: 'drafts', label: 'Drafts', icon: '✏️' },
  { id: 'research', label: 'Research', icon: '🔍' },
  { id: 'archive', label: 'Archive', icon: '🗄️' },
];

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function countWords(text) {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function seedState() {
  return { folders: [], works: [], categories: [] };
}

function Modal({ open, title, children, onClose }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(() => loadState() || seedState());
  const [selectedFolder, setSelectedFolder] = useState(null); // null = all
  const [selectedWork, setSelectedWork] = useState(null);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterCat, setFilterCat] = useState(null);
  const [modal, setModal] = useState(null); // {type, payload}
  const [toast, setToast] = useState(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  }, []);

  // helpers
  const folders = data.folders;
  const works = data.works;
  const categories = data.categories;

  const childrenOf = useCallback((parentId) => folders.filter(f => f.parentId === parentId), [folders]);

  const workCountInFolder = useCallback((folderId) => {
    // includes descendants
    const ids = new Set();
    const collect = (fid) => {
      ids.add(fid);
      folders.filter(f => f.parentId === fid).forEach(f => collect(f.id));
    };
    collect(folderId);
    return works.filter(w => ids.has(w.folderId)).length;
  }, [folders, works]);

  const selectedWorkObj = useMemo(() => works.find(w => w.id === selectedWork) || null, [works, selectedWork]);

  // filtering works for list
  const visibleWorks = useMemo(() => {
    let list = works;
    if (selectedFolder) {
      const ids = new Set();
      const collect = (fid) => { ids.add(fid); folders.filter(f => f.parentId === fid).forEach(f => collect(f.id)); };
      collect(selectedFolder);
      list = list.filter(w => ids.has(w.folderId));
    }
    if (filterType !== 'all') list = list.filter(w => w.type === filterType);
    if (filterCat) list = list.filter(w => (w.categories || []).includes(filterCat));
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(w =>
        w.title.toLowerCase().includes(q) ||
        (w.content || '').toLowerCase().includes(q)
      );
    }
    const folder = selectedFolder ? folders.find(f => f.id === selectedFolder) : null;
    const novelish = folder && (folder.kind === 'novel' || folder.kind === 'series');
    if (novelish) {
      return list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    }
    return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [works, selectedFolder, filterType, filterCat, search, folders]);

  // folder name lookup
  const folderName = useCallback((id) => folders.find(f => f.id === id)?.name || 'Unfiled', [folders]);

  // Mutations
  const updateWork = useCallback((id, patch) => {
    setData(d => ({
      ...d,
      works: d.works.map(w => w.id === id ? { ...w, ...patch, updatedAt: Date.now() } : w),
    }));
  }, []);

  const deleteWork = useCallback((id) => {
    setData(d => ({ ...d, works: d.works.filter(w => w.id !== id) }));
    setSelectedWork(null);
    showToast('Deleted');
  }, [showToast]);

  const createWork = useCallback((payload) => {
    let title = (payload.title || '').trim();
    if (!title && payload.type === 'chapter' && payload.folderId) {
      const n = works.filter(wk => wk.folderId === payload.folderId && wk.type === 'chapter').length + 1;
      title = 'Chapter ' + n;
    }
    if (!title) title = 'Untitled';
    const w = {
      id: uid(),
      title,
      type: payload.type || 'note',
      folderId: payload.folderId || null,
      categories: payload.categories || [],
      content: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setData(d => ({ ...d, works: [w, ...d.works] }));
    setSelectedWork(w.id);
    setModal(null);
    showToast('Created');
  }, [showToast]);

  const createFolder = useCallback((payload) => {
    const f = { id: uid(), name: payload.name, kind: payload.kind || 'general', parentId: payload.parentId || null, createdAt: Date.now() };
    setData(d => ({ ...d, folders: [...d.folders, f] }));
    setModal(null);
    showToast('Folder created');
  }, [showToast]);

  const renameFolder = useCallback((id, name) => {
    setData(d => ({ ...d, folders: d.folders.map(f => f.id === id ? { ...f, name } : f) }));
  }, []);

  const deleteFolder = useCallback((id) => {
    // move works to parent or null, delete descendants
    setData(d => {
      const toDelete = new Set();
      const collect = (fid) => { toDelete.add(fid); d.folders.filter(f => f.parentId === fid).forEach(f => collect(f.id)); };
      collect(id);
      const parentId = d.folders.find(f => f.id === id)?.parentId || null;
      if (selectedFolder && toDelete.has(selectedFolder)) setSelectedFolder(parentId);
      return {
        ...d,
        folders: d.folders.filter(f => !toDelete.has(f.id)),
        works: d.works.map(w => toDelete.has(w.folderId) ? { ...w, folderId: parentId } : w),
      };
    });
    showToast('Folder deleted');
  }, [selectedFolder, showToast]);

  const createCategory = useCallback((payload) => {
    const c = { id: uid(), name: payload.name, color: payload.color || '#7fb069' };
    setData(d => ({ ...d, categories: [...d.categories, c] }));
    setModal(null);
    showToast('Category added');
  }, [showToast]);

  const deleteCategory = useCallback((id) => {
    setData(d => ({
      ...d,
      categories: d.categories.filter(c => c.id !== id),
      works: d.works.map(w => ({ ...w, categories: (w.categories || []).filter(x => x !== id) })),
    }));
  }, []);

  // Folder tree component
  function FolderTree({ parentId, depth }) {
    const kids = childrenOf(parentId);
    return (
      <>
        {kids.map(f => {
          const kind = FOLDER_KINDS.find(k => k.id === f.kind) || FOLDER_KINDS[0];
          const active = selectedFolder === f.id;
          return (
            <div key={f.id}>
              <div
                className={'nav-item' + (active ? ' active' : '')}
                onClick={() => { setSelectedFolder(f.id); setSelectedWork(null); }}
                onDoubleClick={() => setModal({ type: 'renameFolder', payload: f })}
                title="Click to open, double-click to rename"
              >
                <span className="icon">{kind.icon}</span>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                <span className="count">{workCountInFolder(f.id)}</span>
              </div>
              <div className="folder-children">
                <FolderTree parentId={f.id} depth={depth + 1} />
              </div>
            </div>
          );
        })}
      </>
    );
  }

  // Render editor
  if (selectedWorkObj) {
    const w = selectedWorkObj;
    const typeInfo = TYPES.find(t => t.id === w.type) || TYPES[4];
    return (
      <div className="app">
        <TopBar search={search} setSearch={setSearch} onNewWork={() => setModal({ type: 'newWork' })} onNewFolder={() => setModal({ type: 'newFolder' })} />
        <Sidebar
          selectedFolder={selectedFolder} setSelectedFolder={(v) => { setSelectedFolder(v); setSelectedWork(null); }}
          folders={folders} categories={categories} filterCat={filterCat} setFilterCat={setFilterCat}
          filterType={filterType} setFilterType={setFilterType}
          FolderTree={FolderTree} workCountInFolder={workCountInFolder} works={works}
          onNewCategory={() => setModal({ type: 'newCategory' })}
          onDeleteCategory={deleteCategory}
        />
        <div className="main">
          <div className="content">
            <div className="editor">
              <input
                className="editor-title"
                value={w.title}
                onChange={(e) => updateWork(w.id, { title: e.target.value })}
                placeholder="Untitled"
              />
              <div className="editor-toolbar">
                <select value={w.type} onChange={(e) => updateWork(w.id, { type: e.target.value })}>
                  {TYPES.map(t => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
                </select>
                <select value={w.folderId || ''} onChange={(e) => updateWork(w.id, { folderId: e.target.value || null })}>
                  <option value="">Unfiled</option>
                  {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {categories.map(c => {
                    const active = (w.categories || []).includes(c.id);
                    return (
                      <span
                        key={c.id}
                        className={'cat-pill' + (active ? ' active' : '')}
                        style={active ? { borderColor: c.color, color: c.color } : {}}
                        onClick={() => {
                          const cur = w.categories || [];
                          const next = active ? cur.filter(x => x !== c.id) : [...cur, c.id];
                          updateWork(w.id, { categories: next });
                        }}
                      >{c.name}</span>
                    );
                  })}
                </div>
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  <button className="btn sm danger" onClick={() => { if (confirm('Delete this work?')) deleteWork(w.id); }}>Delete</button>
                  <button className="btn sm" onClick={() => setSelectedWork(null)}>← Back</button>
                </div>
              </div>
              <textarea
                className="editor-body"
                value={w.content}
                onChange={(e) => updateWork(w.id, { content: e.target.value })}
                placeholder="Start writing…"
              />
              <div className="editor-footer">
                <span>{typeInfo.icon} {typeInfo.label} · {folderName(w.folderId)}</span>
                <span>{countWords(w.content)} words · saved</span>
              </div>
            </div>
          </div>
        </div>

        {renderModals()}
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  function renderModals() {
    return (
      <>
        <Modal open={modal?.type === 'newWork'} title="New work" onClose={() => setModal(null)}>
          <NewWorkForm folders={folders} categories={categories} onCreate={createWork} onClose={() => setModal(null)} defaultFolderId={modal?.payload?.defaultFolderId} defaultType={modal?.payload?.defaultType} />
        </Modal>
        <Modal open={modal?.type === 'newFolder'} title="New folder" onClose={() => setModal(null)}>
          <NewFolderForm folders={folders} onCreate={createFolder} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'newCategory'} title="New category" onClose={() => setModal(null)}>
          <NewCategoryForm onCreate={createCategory} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'renameFolder'} title="Rename folder" onClose={() => setModal(null)}>
          {modal?.payload && <RenameFolderForm folder={modal.payload} onRename={(name) => { renameFolder(modal.payload.id, name); setModal(null); showToast('Renamed'); }} onClose={() => setModal(null)} />}
        </Modal>
      </>
    );
  }

  return (
    <div className="app">
      <TopBar search={search} setSearch={setSearch} onNewWork={() => setModal({ type: 'newWork' })} onNewFolder={() => setModal({ type: 'newFolder' })} />
      <Sidebar
        selectedFolder={selectedFolder} setSelectedFolder={(v) => { setSelectedFolder(v); setSelectedWork(null); }}
        folders={folders} categories={categories} filterCat={filterCat} setFilterCat={setFilterCat}
        filterType={filterType} setFilterType={setFilterType}
        FolderTree={FolderTree} workCountInFolder={workCountInFolder} works={works}
        onNewCategory={() => setModal({ type: 'newCategory' })}
        onDeleteCategory={deleteCategory}
      />
      <div className="main">
        <div className="content">
          <div className="view-header">
            <div>
              <div className="view-title">
                {selectedFolder ? folders.find(f => f.id === selectedFolder)?.name : 'All works'}
              </div>
              <div className="view-sub">
                {visibleWorks.length}               {visibleWorks.length === 1 ? 'piece' : 'pieces'}
                {filterType !== 'all' && ` · ${TYPES.find(t => t.id === filterType)?.label}`}
                {filterCat && ` · ${categories.find(c => c.id === filterCat)?.name}`}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {selectedFolder && (folders.find(f => f.id === selectedFolder)?.kind === 'novel' || folders.find(f => f.id === selectedFolder)?.kind === 'series') && (
                <button className="btn" onClick={() => setModal({ type: 'newWork', payload: { defaultFolderId: selectedFolder, defaultType: 'chapter' } })}>+ Chapter</button>
              )}
              <button className="btn primary" onClick={() => setModal({ type: 'newWork' })}>+ New work</button>
            </div>
          </div>

          {visibleWorks.length === 0 ? (
            <div className="empty">
              <h3>Nothing here yet</h3>
              <p>Create your first piece, or try a different filter.</p>
              <button className="btn primary" onClick={() => setModal({ type: 'newWork' })}>+ New work</button>
            </div>
          ) : (
            <div className="work-grid">
              {visibleWorks.map(w => {
                const t = TYPES.find(x => x.id === w.type) || TYPES[4];
                return (
                  <div key={w.id} className="work-card" onClick={() => setSelectedWork(w.id)}>
                    <div className="type-badge">{t.icon} {t.label}</div>
                    <div className="title">{w.title || 'Untitled'}</div>
                    <div className="preview">{(w.content || '').slice(0, 160) || 'No content yet…'}</div>
                    <div className="meta">
                      <span>📁 {folderName(w.folderId)}</span>
                      <span>· {countWords(w.content)} words</span>
                      {(w.categories || []).map(cid => {
                        const c = categories.find(x => x.id === cid);
                        if (!c) return null;
                        return <span key={cid} className="cat" style={{ borderColor: c.color, color: c.color }}>{c.name}</span>;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {renderModals()}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function TopBar({ search, setSearch, onNewWork, onNewFolder }) {
  return (
    <div className="topbar">
      <div className="brand">
        <div className="brand-mark">W</div>
        <div>
          <div className="brand-name">W</div>
          <div className="brand-sub">a quiet place to write</div>
        </div>
      </div>
      <div className="search">
        <span className="icon">⌕</span>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search titles and words…"
        />
      </div>
      <div className="topbar-actions">
        <button className="btn" onClick={onNewFolder}>+ Folder</button>
        <button className="btn primary" onClick={onNewWork}>+ Work</button>
      </div>
    </div>
  );
}

function Sidebar({ selectedFolder, setSelectedFolder, folders, categories, filterCat, setFilterCat, filterType, setFilterType, FolderTree, workCountInFolder, works, onNewCategory, onDeleteCategory }) {
  const total = works.length;
  return (
    <div className="sidebar">
      <div>
        <div className="section-title">Library</div>
        <div className={'nav-item' + (selectedFolder === null && filterType === 'all' && !filterCat ? ' active' : '')}
             onClick={() => { setSelectedFolder(null); setFilterType('all'); setFilterCat(null); }}>
          <span className="icon">🌿</span>
          <span style={{ flex: 1 }}>All works</span>
          <span className="count">{total}</span>
        </div>
        <div className="section-title" style={{ marginTop: 10 }}>Folders</div>
        <FolderTree parentId={null} depth={0} />
      </div>

      <div>
        <div className="section-title">Filter by type</div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          style={{ width: '100%', background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 10px', fontSize: 13 }}
        >
          <option value="all">All types</option>
          {TYPES.map(t => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
        </select>
      </div>

      <div>
        <div className="section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Categories</span>
          <button className="btn sm ghost" onClick={onNewCategory} style={{ padding: '2px 6px' }}>+</button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {categories.map(c => (
            <span
              key={c.id}
              className={'cat-pill' + (filterCat === c.id ? ' active' : '')}
              style={filterCat === c.id ? { borderColor: c.color, color: c.color } : {}}
              onClick={() => setFilterCat(filterCat === c.id ? null : c.id)}
              onContextMenu={(e) => { e.preventDefault(); if (confirm('Delete category "' + c.name + '"?')) onDeleteCategory(c.id); }}
              title="Click to filter, right-click to delete"
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: c.color, display: 'inline-block' }} />
              {c.name}
            </span>
          ))}
          {categories.length === 0 && <span style={{ color: 'var(--muted)', fontSize: 12 }}>No categories yet.</span>}
        </div>
      </div>
    </div>
  );
}

function NewWorkForm({ folders, categories, onCreate, onClose, defaultFolderId, defaultType }) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState(defaultType || 'note');
  const [folderId, setFolderId] = useState(defaultFolderId || '');
  const [cats, setCats] = useState([]);
  return (
    <div>
      <label>Title</label>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="My new work" autoFocus />
      <label style={{ marginTop: 8 }}>Type</label>
      <select value={type} onChange={(e) => setType(e.target.value)}>
        {TYPES.map(t => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
      </select>
      <label style={{ marginTop: 8 }}>Folder</label>
      <select value={folderId} onChange={(e) => setFolderId(e.target.value)}>
        <option value="">Unfiled</option>
        {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      {categories.length > 0 && (
        <>
          <label style={{ marginTop: 8 }}>Categories</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {categories.map(c => {
              const active = cats.includes(c.id);
              return (
                <span key={c.id} className={'cat-pill' + (active ? ' active' : '')}
                      style={active ? { borderColor: c.color, color: c.color } : {}}
                      onClick={() => setCats(active ? cats.filter(x => x !== c.id) : [...cats, c.id])}>
                  {c.name}
                </span>
              );
            })}
          </div>
        </>
      )}
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => onCreate({ title: title.trim(), type, folderId: folderId || null, categories: cats })}>Create</button>
      </div>
    </div>
  );
}

function NewFolderForm({ folders, onCreate, onClose }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('general');
  const [parentId, setParentId] = useState('');
  return (
    <div>
      <label>Name</label>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New folder" autoFocus />
      <label style={{ marginTop: 8 }}>Kind</label>
      <select value={kind} onChange={(e) => setKind(e.target.value)}>
        {FOLDER_KINDS.map(k => <option key={k.id} value={k.id}>{k.icon} {k.label}</option>)}
      </select>
      <label style={{ marginTop: 8 }}>Parent folder (optional)</label>
      <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
        <option value="">None (top level)</option>
        {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!name.trim()} onClick={() => onCreate({ name: name.trim(), kind, parentId: parentId || null })}>Create</button>
      </div>
    </div>
  );
}

function NewCategoryForm({ onCreate, onClose }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#7fb069');
  return (
    <div>
      <label>Name</label>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Draft, Final, Favorite" autoFocus />
      <label style={{ marginTop: 8 }}>Color</label>
      <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ height: 40 }} />
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!name.trim()} onClick={() => onCreate({ name: name.trim(), color })}>Add</button>
      </div>
    </div>
  );
}

function RenameFolderForm({ folder, onRename, onClose }) {
  const [name, setName] = useState(folder.name);
  return (
    <div>
      <label>Name</label>
      <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!name.trim()} onClick={() => onRename(name.trim())}>Rename</button>
      </div>
    </div>
  );
}
