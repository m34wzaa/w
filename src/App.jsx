import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';

const STORAGE_KEY = 'w:data:v3';

const TYPES = [
  { id: 'novel', label: 'Novel', icon: ' ' },
  { id: 'part', label: 'Part', icon: ' ' },
  { id: 'chapter', label: 'Chapter', icon: ' ' },
  { id: 'scene', label: 'Scene', icon: ' ' },
  { id: 'short', label: 'Short story', icon: ' ' },
  { id: 'poem', label: 'Poem', icon: ' ' },
  { id: 'note', label: 'Note', icon: ' ' },
];

const FOLDER_KINDS = [
  { id: 'general', label: 'General', icon: ' ' },
  { id: 'novel', label: 'Novel', icon: ' ' },
  { id: 'series', label: 'Series', icon: ' ' },
  { id: 'poetry', label: 'Poetry', icon: ' ' },
  { id: 'short', label: 'Short stories', icon: ' ' },
  { id: 'collection', label: 'Collection', icon: ' ' },
  { id: 'drafts', label: 'Drafts', icon: ' ' },
  { id: 'research', label: 'Research', icon: ' ' },
  { id: 'archive', label: 'Archive', icon: ' ' },
];

const FONTS = [
  { id: 'serif', label: 'Serif', value: 'Georgia, "Times New Roman", serif' },
  { id: 'sans', label: 'Sans', value: '"Inter", "Segoe UI", system-ui, sans-serif' },
  { id: 'mono', label: 'Mono', value: '"JetBrains Mono", "Fira Code", monospace' },
  { id: 'dyslexic', label: 'Dyslexia-friendly', value: '"OpenDyslexic", "Comic Sans MS", cursive' },
];

const THEMES = [
  { id: 'night', label: 'Night (Forest)' },
  { id: 'evening', label: 'Evening' },
  { id: 'day', label: 'Day' },
];

function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
function countWords(text) { if (!text) return 0; const plain = String(text).replace(/<[^>]*>/g, ' '); return plain.trim().split(/\s+/).filter(Boolean).length; }
function todayKey() { const d = new Date(); return d.toISOString().slice(0, 10); }
function loadState() { try { const raw = localStorage.getItem(STORAGE_KEY); if (!raw) return null; return JSON.parse(raw); } catch { return null; } }
function seedState() { return { folders: [], works: [], categories: [], stats: { date: todayKey(), todayWords: 0, prevTotal: 0, history: {}, completedDays: [], streak: 0, longestStreak: 0 }, prefs: { theme: 'night' } }; }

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
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [selectedWork, setSelectedWork] = useState(null);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterCat, setFilterCat] = useState(null);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);
  const [view, setView] = useState('library'); // library | studio
  const [studioNovel, setStudioNovel] = useState(null);
  const [focusMode, setFocusMode] = useState(false);
  const [typewriter, setTypewriter] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [flowOpen, setFlowOpen] = useState(false);
  const [studioTab, setStudioTab] = useState('notes'); // notes | planning | goals | sprint | comments | versions
  const [showChapterChars, setShowChapterChars] = useState(false);
  const [showChapterLocs, setShowChapterLocs] = useState(false);
  const [showChapterLore, setShowChapterLore] = useState(false);
  const [notesSubTab, setNotesSubTab] = useState('characters');
  const [studioMode, setStudioMode] = useState('manuscript'); // manuscript | notebook
  const [notebookEdit, setNotebookEdit] = useState(null); // { kind, id } | null
  const editorRef = useRef(null);

  // ensure stats exists
  useEffect(() => {
    setData(d => {
      if (d.stats && d.prefs) return d;
      return { ...d, stats: d.stats || seedState().stats, prefs: d.prefs || { theme: 'night' } };
    });
  }, []);

  // theme apply
  useEffect(() => {
    const t = data.prefs?.theme || 'night';
    document.documentElement.setAttribute('data-theme', t);
  }, [data.prefs?.theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const showToast = useCallback((msg) => { setToast(msg); setTimeout(() => setToast(null), 2000); }, []);

  const folders = data.folders;
  const works = data.works;
  const categories = data.categories;
  const stats = data.stats || seedState().stats;
  const prefs = data.prefs || { theme: 'night' };

  // writing stats tracking
  const totalWords = useMemo(() => works.reduce((s, w) => s + countWords(w.content), 0), [works]);
  useEffect(() => {
    setData(d => {
      const st = d.stats || seedState().stats;
      const today = todayKey();
      let next = { ...st };
      if (st.date !== today) {
        next = { ...st, date: today, todayWords: 0, prevTotal: totalWords, history: { ...st.history } };
      } else {
        const delta = totalWords - (st.prevTotal || 0);
        if (delta > 0) next.todayWords = (st.todayWords || 0) + delta;
        next.prevTotal = totalWords;
      }
      // record history
      next.history = { ...(next.history || {}) };
      next.history[today] = Math.max(next.history[today] || 0, next.todayWords || 0);
      // streak
      const completed = new Set(next.completedDays || []);
      const dailyGoal = d.goals?.daily || 0;
      if (dailyGoal > 0 && (next.todayWords || 0) >= dailyGoal) completed.add(today);
      next.completedDays = Array.from(completed);
      // compute streak
      let streak = 0;
      const cur = new Date();
      while (true) {
        const k = cur.toISOString().slice(0, 10);
        if (completed.has(k)) { streak++; cur.setDate(cur.getDate() - 1); } else break;
        if (streak > 365) break;
      }
      next.streak = streak;
      next.longestStreak = Math.max(next.longestStreak || 0, streak);
      if (JSON.stringify(next) === JSON.stringify(st)) return d;
      return { ...d, stats: next };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalWords]);

  const childrenOf = useCallback((parentId) => folders.filter(f => f.parentId === parentId), [folders]);
  const workCountInFolder = useCallback((folderId) => {
    const ids = new Set();
    const collect = (fid) => { ids.add(fid); folders.filter(f => f.parentId === fid).forEach(f => collect(f.id)); };
    collect(folderId);
    return works.filter(w => ids.has(w.folderId)).length;
  }, [folders, works]);

  const selectedWorkObj = useMemo(() => works.find(w => w.id === selectedWork) || null, [works, selectedWork]);

  const visibleWorks = useMemo(() => {
    let list = works.filter(w => w.type !== 'chapter');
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
      list = list.filter(w => w.title.toLowerCase().includes(q) || (w.content || '').toLowerCase().includes(q));
    }
    const folder = selectedFolder ? folders.find(f => f.id === selectedFolder) : null;
    const novelish = folder && (folder.kind === 'novel' || folder.kind === 'series');
    if (novelish) return list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [works, selectedFolder, filterType, filterCat, search, folders]);

  const folderName = useCallback((id) => folders.find(f => f.id === id)?.name || 'Unfiled', [folders]);

  const updateWork = useCallback((id, patch) => {
    setData(d => ({ ...d, works: d.works.map(w => w.id === id ? { ...w, ...patch, updatedAt: Date.now() } : w) }));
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
      id: uid(), title, type: payload.type || 'note', folderId: payload.folderId || null,
      categories: payload.categories || [], content: '', order: null,
      createdAt: Date.now(), updatedAt: Date.now(),
      comments: [], versions: [], characters: [], locations: [], lore: [],
    };
    setData(d => ({ ...d, works: [w, ...d.works] }));
    setSelectedWork(w.id);
    setModal(null);
    showToast('Created');
    // milestone check
    setTimeout(() => {}, 0);
  }, [works, showToast]);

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
    setData(d => {
      const toDelete = new Set();
      const collect = (fid) => { toDelete.add(fid); d.folders.filter(f => f.parentId === fid).forEach(f => collect(f.id)); };
      collect(id);
      const parentId = d.folders.find(f => f.id === id)?.parentId || null;
      if (selectedFolder && toDelete.has(selectedFolder)) setSelectedFolder(parentId);
      return { ...d, folders: d.folders.filter(f => !toDelete.has(f.id)), works: d.works.map(w => toDelete.has(w.folderId) ? { ...w, folderId: parentId } : w) };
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
    setData(d => ({ ...d, categories: d.categories.filter(c => c.id !== id), works: d.works.map(w => ({ ...w, categories: (w.categories || []).filter(x => x !== id) })) }));
  }, []);

  // goals
  const setGoal = useCallback((patch) => {
    setData(d => ({ ...d, goals: { ...(d.goals || {}), ...patch } }));
  }, []);

  const setWritingPref = useCallback((patch) => {
    setData(d => ({ ...d, writingPrefs: { ...(d.writingPrefs || {}), ...patch } }));
  }, []);

  const setTheme = useCallback((t) => {
    setData(d => ({ ...d, prefs: { ...(d.prefs || {}), theme: t } }));
  }, []);

  // notes (per novel)
  const novelNotesBase = { characters: [], locations: [], lore: [], notes: [], facts: [], motifs: [], themeStatement: '' };
  const novelNotes = studioNovel ? { ...novelNotesBase, ...(data.novelNotes?.[studioNovel] || {}) } : novelNotesBase;
  const setNovelNotes = useCallback((patch) => {
    setData(d => {
      const all = d.novelNotes || {};
      const cur = { ...novelNotesBase, ...(all[studioNovel] || {}) };
      return { ...d, novelNotes: { ...all, [studioNovel]: { ...cur, ...patch } } };
    });
  }, [studioNovel]);

  // planning grid
  const planning = (studioNovel && data.planning?.[studioNovel]) || { rows: [], cells: {} };
  const setPlanning = useCallback((patch) => {
    setData(d => {
      const all = d.planning || {};
      const cur = all[studioNovel] || { rows: [], cells: {} };
      return { ...d, planning: { ...all, [studioNovel]: { ...cur, ...patch } } };
    });
  }, [studioNovel]);

  // comments
  const addComment = useCallback((workId, text) => {
    setData(d => ({ ...d, works: d.works.map(w => w.id === workId ? { ...w, comments: [...(w.comments || []), { id: uid(), text, createdAt: Date.now(), resolved: false }] } : w) }));
  }, []);
  const toggleComment = useCallback((workId, cid) => {
    setData(d => ({ ...d, works: d.works.map(w => w.id === workId ? { ...w, comments: (w.comments || []).map(c => c.id === cid ? { ...c, resolved: !c.resolved } : c) } : w) }));
  }, []);
  const deleteComment = useCallback((workId, cid) => {
    setData(d => ({ ...d, works: d.works.map(w => w.id === workId ? { ...w, comments: (w.comments || []).filter(c => c.id !== cid) } : w) }));
  }, []);

  // versions
  const saveVersion = useCallback((workId) => {
    const w = works.find(x => x.id === workId);
    if (!w) return;
    setData(d => ({ ...d, works: d.works.map(x => x.id === workId ? { ...x, versions: [{ id: uid(), content: x.content, createdAt: Date.now(), wordCount: countWords(x.content) }, ...(x.versions || [])].slice(0, 20) } : x) }));
    showToast('Version saved');
  }, [works, showToast]);
  const restoreVersion = useCallback((workId, vid) => {
    const w = works.find(x => x.id === workId);
    const v = (w?.versions || []).find(x => x.id === vid);
    if (!v) return;
    if (!confirm('Restore this version? Current text will be replaced.')) return;
    updateWork(workId, { content: v.content });
    showToast('Restored');
  }, [works, updateWork, showToast]);

  // export
  const exportWork = useCallback((w, format) => {
    if (!w) return;
    let content = w.content || '';
    let mime = 'text/plain';
    let ext = 'txt';
    if (format === 'md') { content = '# ' + w.title + '\n\n' + content; ext = 'md'; }
    else if (format === 'html') { content = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + w.title + '</title></head><body><h1>' + w.title + '</h1><pre>' + content.replace(/</g,'&lt;') + '</pre></body></html>'; mime = 'text/html'; ext = 'html'; }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = (w.title || 'untitled') + '.' + ext;
    a.click(); URL.revokeObjectURL(url);
  }, []);

  const exportNovel = useCallback((novelId, format) => {
    const novel = folders.find(f => f.id === novelId);
    const chapters = works.filter(w => w.folderId === novelId).sort((a,b) => (a.createdAt||0)-(b.createdAt||0));
    let content = '# ' + (novel?.name || 'Novel') + '\n\n';
    chapters.forEach(c => { content += '## ' + c.title + '\n\n' + (c.content || '') + '\n\n'; });
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = (novel?.name || 'novel') + '.txt'; a.click(); URL.revokeObjectURL(url);
  }, [folders, works]);

  // milestone toasts
  useEffect(() => {
    const g = data.goals?.projectWords;
    if (g && totalWords >= g && !data._milestoneHit) {
      showToast('🎉 Project word goal reached!');
      setData(d => ({ ...d, _milestoneHit: true }));
    }
  }, [totalWords, data.goals?.projectWords, data._milestoneHit, showToast]);

  // focus mode class
  useEffect(() => {
    document.body.classList.toggle('focus-mode', focusMode);
  }, [focusMode]);

  // typewriter scroll
  const handleEditorInput = useCallback(() => {
    if (!editorRef.current) return;
    updateWork(selectedWork, { content: editorRef.current.innerHTML });
    if (typewriter && editorRef.current) {
      const ta = editorRef.current;
      const lineHeight = parseFloat(getComputedStyle(ta).lineHeight) || 24;
      const lines = (ta.innerText || '').split('\n').length;
      const target = lines * lineHeight - ta.clientHeight / 2;
      ta.scrollTop = Math.max(0, target);
    }
  }, [selectedWork, updateWork, typewriter]);

  useEffect(() => {
    if (!editorRef.current) return;
    if (document.activeElement === editorRef.current) return;
    const c = selectedWorkObj?.content || '';
    const html = c.includes('<') ? c : c.replace(/\n/g, '<br>');
    if (editorRef.current.innerHTML !== html) editorRef.current.innerHTML = html;
  }, [selectedWork, selectedWorkObj?.content]);

  const formatText = useCallback((cmd) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, null);
    handleEditorInput();
  }, [handleEditorInput]);

  const handleEditorKeyDown = useCallback((e) => {
    // convert a line starting with '- ' into a bullet list
    if (e.key === ' ') {
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const range = sel.getRangeAt(0);
        const node = range.startContainer;
        if (node && node.nodeType === Node.TEXT_NODE) {
          const before = node.textContent.slice(0, range.startOffset);
          if (before === '-' || before.endsWith('\n-') || before.endsWith(' -')) {
            e.preventDefault();
            // remove the dash
            const text = node.textContent;
            const pos = range.startOffset;
            node.textContent = text.slice(0, pos - 1) + text.slice(pos);
            // move cursor back one
            const r = document.createRange();
            r.setStart(node, pos - 1);
            r.collapse(true);
            sel.removeAllRanges();
            sel.addRange(r);
            document.execCommand('insertUnorderedList');
            handleEditorInput();
          }
        }
      }
    }
  }, [handleEditorInput]);

  // find/replace
  const doReplace = useCallback(() => {
    if (!selectedWorkObj || !findText) return;
    const content = selectedWorkObj.content || '';
    const next = content.split(findText).join(replaceText);
    updateWork(selectedWork, { content: next });
    showToast('Replaced');
  }, [selectedWorkObj, findText, replaceText, selectedWork, updateWork, showToast]);

  // snippet for socials
  const snippet = selectedWorkObj ? (selectedWorkObj.content || '').slice(0, 280) : '';

  // Folder tree
  function FolderTree({ parentId }) {
    const kids = childrenOf(parentId);
    return (
      <>
        {kids.map(f => {
          const kind = FOLDER_KINDS.find(k => k.id === f.kind) || FOLDER_KINDS[0];
          const active = selectedFolder === f.id;
          const isNovel = f.kind === 'novel' || f.kind === 'series';
          return (
            <div key={f.id}>
              <div className={'nav-item' + (active ? ' active' : '')}
                   onClick={() => {
                     if (isNovel) { setStudioNovel(f.id); setView('studio'); setSelectedWork(null); setStudioMode('manuscript'); }
                     else { setSelectedFolder(f.id); setSelectedWork(null); setView('library'); }
                   }}
                   onDoubleClick={() => setModal({ type: 'renameFolder', payload: f })}
                   title="Click to open, double-click to rename">
                <span className="icon">{kind.icon}</span>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                <span className="count">{workCountInFolder(f.id)}</span>
              </div>
              <div className="folder-children"><FolderTree parentId={f.id} /></div>
            </div>
          );
        })}
      </>
    );
  }

  function renderModals() {
    return (
      <>
        <Modal open={modal?.type === 'newWork'} title="New work" onClose={() => setModal(null)}>
          <NewWorkForm folders={folders} categories={categories} onCreate={createWork} onClose={() => setModal(null)} defaultFolderId={modal?.payload?.defaultFolderId} defaultType={modal?.payload?.defaultType} />
        </Modal>
        <Modal open={modal?.type === 'newFolder'} title="New folder" onClose={() => setModal(null)}>
          <NewFolderForm folders={folders} onCreate={createFolder} onClose={() => setModal(null)} defaultKind={modal?.payload?.defaultKind} />
        </Modal>
        <Modal open={modal?.type === 'newCategory'} title="New category" onClose={() => setModal(null)}>
          <NewCategoryForm onCreate={createCategory} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'renameFolder'} title="Rename folder" onClose={() => setModal(null)}>
          {modal?.payload && <RenameFolderForm folder={modal.payload} onRename={(name) => { renameFolder(modal.payload.id, name); setModal(null); showToast('Renamed'); }} onClose={() => setModal(null)} />}
        </Modal>
        <Modal open={modal?.type === 'newCharacter'} title="New character" onClose={() => setModal(null)}>
          <SimpleNoteForm placeholder="Character name" onSave={(name, desc) => { setNovelNotes({ characters: [...(novelNotes.characters || []), { id: uid(), name, desc }] }); setModal(null); showToast('Added'); }} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'editCharacter'} title="Edit character" onClose={() => setModal(null)}>
          {(() => {
            const c = (novelNotes.characters || []).find(x => x.id === modal?.payload?.id);
            if (!c) return null;
            return <SimpleNoteForm placeholder="Character name" initialName={c.name} initialDesc={c.desc} onSave={(name, desc) => { setNovelNotes({ characters: (novelNotes.characters || []).map(x => x.id === c.id ? { ...x, name, desc } : x) }); setModal(null); showToast('Saved'); }} onClose={() => setModal(null)} />;
          })()}
        </Modal>
        <Modal open={modal?.type === 'editLocation'} title="Edit location" onClose={() => setModal(null)}>
          {(() => {
            const c = (novelNotes.locations || []).find(x => x.id === modal?.payload?.id);
            if (!c) return null;
            return <SimpleNoteForm placeholder="Location name" initialName={c.name} initialDesc={c.desc} onSave={(name, desc) => { setNovelNotes({ locations: (novelNotes.locations || []).map(x => x.id === c.id ? { ...x, name, desc } : x) }); setModal(null); showToast('Saved'); }} onClose={() => setModal(null)} />;
          })()}
        </Modal>
        <Modal open={modal?.type === 'editLore'} title="Edit lore" onClose={() => setModal(null)}>
          {(() => {
            const c = (novelNotes.lore || []).find(x => x.id === modal?.payload?.id);
            if (!c) return null;
            return <SimpleNoteForm placeholder="Title" initialName={c.name} initialDesc={c.desc} onSave={(name, desc) => { setNovelNotes({ lore: (novelNotes.lore || []).map(x => x.id === c.id ? { ...x, name, desc } : x) }); setModal(null); showToast('Saved'); }} onClose={() => setModal(null)} />;
          })()}
        </Modal>
        <Modal open={modal?.type === 'newLocation'} title="New location" onClose={() => setModal(null)}>
          <SimpleNoteForm placeholder="Location name" onSave={(name, desc) => { setNovelNotes({ locations: [...(novelNotes.locations || []), { id: uid(), name, desc }] }); setModal(null); showToast('Added'); }} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'newLore'} title="New lore / research note" onClose={() => setModal(null)}>
          <SimpleNoteForm placeholder="Title" onSave={(name, desc) => { setNovelNotes({ lore: [...(novelNotes.lore || []), { id: uid(), name, desc }] }); setModal(null); showToast('Added'); }} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'newNotebookNote'} title="New notebook note" onClose={() => setModal(null)}>
          <SimpleNoteForm placeholder="Note title" onSave={(name, desc) => { setNovelNotes({ notes: [...(novelNotes.notes || []), { id: uid(), name, desc, createdAt: Date.now() }] }); setModal(null); showToast('Added'); }} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'help'} title="How to add chapters" onClose={() => setModal(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, lineHeight: 1.6 }}>
            <p>1. Create a folder: click “+ Folder”, name it, and set Kind to “Novel”.</p>
            <p>2. Click the folder in the sidebar, then “Open studio”.</p>
            <p>3. In Manuscript mode, click “+ New chapter” (top bar or sidebar).</p>
            <p>Chapters are saved automatically and listed on the left in order.</p>
            <div className="modal-actions"><button className="btn primary" onClick={() => setModal(null)}>Got it</button></div>
          </div>
        </Modal>
        <Modal open={modal?.type === 'newThroughline'} title="New throughline (plot thread)" onClose={() => setModal(null)}>
          <ThroughlineForm onCreate={(label) => { const rows = [...(planning.rows || []), { id: uid(), label }]; setPlanning({ rows }); setModal(null); }} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'newFact'} title="New fact (continuity)" onClose={() => setModal(null)}>
          <SimpleNoteForm placeholder="Fact (e.g. Eye color)" onSave={(name, desc) => { setNovelNotes({ facts: [...(novelNotes.facts || []), { id: uid(), name, desc }] }); setModal(null); showToast('Added'); }} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'editFact'} title="Edit fact" onClose={() => setModal(null)}>
          {(() => { const c = (novelNotes.facts || []).find(x => x.id === modal?.payload?.id); if (!c) return null; return <SimpleNoteForm placeholder="Fact" initialName={c.name} initialDesc={c.desc} onSave={(name, desc) => { setNovelNotes({ facts: (novelNotes.facts || []).map(x => x.id === c.id ? { ...x, name, desc } : x) }); setModal(null); showToast('Saved'); }} onClose={() => setModal(null)} />; })()}
        </Modal>
        <Modal open={modal?.type === 'newMotif'} title="New motif / theme" onClose={() => setModal(null)}>
          <SimpleNoteForm placeholder="Motif or symbol" onSave={(name, desc) => { setNovelNotes({ motifs: [...(novelNotes.motifs || []), { id: uid(), name, desc }] }); setModal(null); showToast('Added'); }} onClose={() => setModal(null)} />
        </Modal>
        <Modal open={modal?.type === 'editMotif'} title="Edit motif" onClose={() => setModal(null)}>
          {(() => { const c = (novelNotes.motifs || []).find(x => x.id === modal?.payload?.id); if (!c) return null; return <SimpleNoteForm placeholder="Motif" initialName={c.name} initialDesc={c.desc} onSave={(name, desc) => { setNovelNotes({ motifs: (novelNotes.motifs || []).map(x => x.id === c.id ? { ...x, name, desc } : x) }); setModal(null); showToast('Saved'); }} onClose={() => setModal(null)} />; })()}
        </Modal>
        <Modal open={modal?.type === 'inspire'} title="Inspiration" onClose={() => setModal(null)}>
          <InspirePanel />
        </Modal>
      </>
    );
  }

  // ---------- STUDIO VIEW ----------
  if (view === 'studio' && studioNovel) {
    const novel = folders.find(f => f.id === studioNovel);
    const chapters = works.filter(w => w.folderId === studioNovel).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    const wp = data.writingPrefs || {};
    const font = FONTS.find(f => f.id === (wp.font || 'serif')) || FONTS[0];
    const novelGoals = data.goals || {};
    const writingPrefs = {
      fontFamily: font.value,
      fontSize: wp.fontSize || 18,
      lineHeight: wp.lineHeight || 1.7,
      indent: wp.indent ?? 24,
      paraSpacing: wp.paraSpacing ?? 0,
    };
    const notebookNotes = novelNotes.notes || [];

    const newChapter = () => setModal({ type: 'newWork', payload: { defaultFolderId: studioNovel, defaultType: 'chapter' } });

    return (
      <div className={'app studio ' + (focusMode ? 'focus' : '')}>
        <TopBar search={search} setSearch={setSearch} onNewWork={() => {
          if (studioMode === 'notebook') setNotebookEdit({ kind: 'notes', id: null });
          else setModal({ type: 'newWork', payload: { defaultFolderId: studioNovel, defaultType: 'chapter' } });
        }} onNewFolder={() => setModal({ type: 'newFolder' })} onNewChapter={newChapter} theme={prefs.theme} setTheme={setTheme} help={() => setModal({ type: 'help' })} onInspire={() => setModal({ type: 'inspire' })} />
        {!focusMode && (
          <div className="sidebar">
            <div className="section-title">Novel</div>
            <div className="nav-item" onClick={() => { setView('library'); setStudioNovel(null); setNotebookEdit(null); }} style={{ cursor: 'pointer' }}>← Back to library</div>
            <div style={{ padding: '8px 10px', fontWeight: 700, color: 'var(--accent-soft)' }}>{(FOLDER_KINDS.find(k=>k.id===novel?.kind)||FOLDER_KINDS[0]).icon} {novel?.name}</div>
            <div style={{ display: 'flex', gap: 4, margin: '8px 0 4px' }}>
              <button className={'btn sm' + (studioMode === 'manuscript' ? ' primary' : '')} onClick={() => { setStudioMode('manuscript'); setNotebookEdit(null); }}>Manuscript</button>
              <button className={'btn sm' + (studioMode === 'notebook' ? ' primary' : '')} onClick={() => { setStudioMode('notebook'); setNotebookEdit(null); }}>Notebook</button>
            </div>
            {studioMode === 'manuscript' && (
              <>
                <div className="section-title" style={{ marginTop: 8 }}>Chapters ({chapters.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {chapters.map((c, i) => (
                    <div key={c.id} className={'nav-item' + (selectedWork === c.id ? ' active' : '')} onClick={() => setSelectedWork(c.id)} style={{ justifyContent: 'space-between' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{i + 1}. {c.title}</span>
                      <span className="count">{countWords(c.content)}</span>
                    </div>
                  ))}
                  {chapters.length === 0 && (
                    <div style={{ color: 'var(--muted)', fontSize: 12, padding: '4px 10px' }}>No chapters yet.</div>
                  )}
                </div>
                <button className="btn primary" style={{ marginTop: 8, width: '100%', justifyContent: 'center' }} onClick={newChapter}>+ New chapter</button>
                <button className="btn sm" style={{ marginTop: 4 }} onClick={() => setModal({ type: 'newWork', payload: { defaultFolderId: studioNovel, defaultType: 'scene' } })}>+ Scene</button>
                <div style={{ marginTop: 12 }}>
                  <button className="btn sm" onClick={() => exportNovel(studioNovel, 'txt')}>Export novel</button>
                </div>
                <div style={{ marginTop: 10, color: 'var(--muted)', fontSize: 11, padding: '0 10px', lineHeight: 1.5 }}>
                  Tip: click “+ New chapter” above to add chapters. They appear in order on the left.
                </div>
              </>
            )}
            {studioMode === 'notebook' && (
              <>
                <div className="section-title" style={{ marginTop: 8 }}>Notebook</div>
                <div style={{ color: 'var(--muted)', fontSize: 12, padding: '0 10px', lineHeight: 1.5 }}>
                  Store notes about your novel here: characters, locations, lore, and free-form notes.
                </div>
                <button className="btn sm primary" style={{ marginTop: 8 }} onClick={() => setNotebookEdit({ kind: 'notes', id: null })}>+ New note</button>
              </>
            )}
          </div>
        )}
        <div className="main">
          {notebookEdit ? (
            <div className="content" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <NotebookItemEditor kind={notebookEdit.kind} id={notebookEdit.id} novelNotes={novelNotes} setNovelNotes={setNovelNotes} onClose={() => setNotebookEdit(null)} showToast={showToast} />
            </div>
          ) : studioMode === 'notebook' ? (
            <div className="content">
              <NotebookView novelNotes={novelNotes} setNovelNotes={setNovelNotes} setModal={setModal} chapters={chapters} setNotebookEdit={setNotebookEdit} />
            </div>
          ) : selectedWorkObj ? (
            <div className="content" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="editor-toolbar" style={{ flexWrap: 'wrap' }}>
                <button className="btn sm" onClick={() => setFocusMode(f => !f)}>{focusMode ? 'Exit focus' : 'Focus mode'}</button>
                <button className="btn sm" onClick={() => setTypewriter(t => !t)}>{typewriter ? 'Typewriter on' : 'Typewriter'}</button>
                <button className="btn sm" onClick={() => formatText('bold')}><b>B</b></button>
                <button className="btn sm" onClick={() => formatText('italic')}><i>I</i></button>
                <button className="btn sm" onClick={() => formatText('insertUnorderedList')}>• List</button>
                <button className="btn sm" onClick={() => setShowReplace(s => !s)}>Find/Replace</button>
                <button className="btn sm" onClick={() => saveVersion(selectedWork)}>Save version</button>
                <select value={wp.font || 'serif'} onChange={(e) => setWritingPref({ font: e.target.value })} style={{ width: 140 }}>
                  {FONTS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
                <label style={{ fontSize: 12, color: 'var(--muted)' }}>Size</label>
                <input type="number" value={writingPrefs.fontSize} onChange={(e) => setWritingPref({ fontSize: +e.target.value })} style={{ width: 56 }} />
                <label style={{ fontSize: 12, color: 'var(--muted)' }}>Line</label>
                <input type="number" step="0.1" value={writingPrefs.lineHeight} onChange={(e) => setWritingPref({ lineHeight: +e.target.value })} style={{ width: 56 }} />
                <label style={{ fontSize: 12, color: 'var(--muted)' }}>Indent</label>
                <input type="number" value={writingPrefs.indent} onChange={(e) => setWritingPref({ indent: +e.target.value })} style={{ width: 56 }} />
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  <button className="btn sm" onClick={() => exportWork(selectedWorkObj, 'txt')}>TXT</button>
                  <button className="btn sm" onClick={() => exportWork(selectedWorkObj, 'md')}>MD</button>
                  <button className="btn sm" onClick={() => exportWork(selectedWorkObj, 'html')}>HTML</button>
                  <button className="btn sm danger" onClick={() => { if (confirm('Delete?')) deleteWork(selectedWork); }}>Delete</button>
                </div>
              </div>
              {showReplace && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Find" style={{ flex: 1 }} />
                  <input value={replaceText} onChange={(e) => setReplaceText(e.target.value)} placeholder="Replace" style={{ flex: 1 }} />
                  <button className="btn sm" onClick={doReplace}>Replace all</button>
                </div>
              )}
              <input className="editor-title" value={selectedWorkObj.title} onChange={(e) => updateWork(selectedWork, { title: e.target.value })} placeholder="Untitled" />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                <input value={selectedWorkObj.changes || ''} onChange={(e) => updateWork(selectedWork, { changes: e.target.value })} placeholder="What changes in this chapter?" style={{ flex: 1, minWidth: 180 }} />
                <input value={selectedWorkObj.stake || ''} onChange={(e) => updateWork(selectedWork, { stake: e.target.value })} placeholder="What is at stake?" style={{ flex: 1, minWidth: 180 }} />
                <label style={{ fontSize: 12, color: 'var(--muted)', alignSelf: 'center' }}>Goal</label>
                <input type="number" value={selectedWorkObj.wordGoal || 0} onChange={(e) => updateWork(selectedWork, { wordGoal: +e.target.value })} style={{ width: 70 }} />
              </div>
              <div
                ref={editorRef}
                className="editor-body"
                contentEditable
                suppressContentEditableWarning
                onInput={handleEditorInput}
                onKeyDown={handleEditorKeyDown}
                style={{ fontFamily: writingPrefs.fontFamily, fontSize: writingPrefs.fontSize, lineHeight: writingPrefs.lineHeight, textIndent: writingPrefs.indent + 'px', marginBottom: writingPrefs.paraSpacing + 'px', minHeight: 200, outline: 'none' }}
                data-placeholder="Start writing…"
              />
              <div className="editor-footer">
                <span>{countWords(selectedWorkObj.content)} words · {selectedWorkObj.type} · ~{Math.max(0, Math.ceil(countWords(selectedWorkObj.content) / 200))} min read{selectedWorkObj.wordGoal ? ' · goal ' + countWords(selectedWorkObj.content) + '/' + selectedWorkObj.wordGoal : ''}</span>
                <span>saved · {selectedWorkObj.comments?.length || 0} comments</span>
              </div>
              {!focusMode && (
                <div className="editor-toolbar" style={{ borderTop: '1px solid var(--border-soft)', paddingTop: 10 }}>
                  <button className="btn sm" onClick={() => setShowChapterChars(s => !s)}>{showChapterChars ? 'Hide characters' : 'Characters'}</button>
                  <button className="btn sm" onClick={() => setShowChapterLocs(s => !s)}>{showChapterLocs ? 'Hide places' : 'Places'}</button>
                  <button className="btn sm" onClick={() => setShowChapterLore(s => !s)}>{showChapterLore ? 'Hide lore' : 'Lore'}</button>
                <button className="btn sm" onClick={() => setStudioTab('notes')}>Notes</button>
                  <button className="btn sm" onClick={() => setStudioTab('planning')}>Planning grid</button>
                  <button className="btn sm" onClick={() => setStudioTab('goals')}>Goals & analytics</button>
                  <button className="btn sm" onClick={() => setStudioTab('sprint')}>Sprint</button>
                  <button className="btn sm" onClick={() => setStudioTab('versions')}>Versions</button>
                  <button className="btn sm" onClick={() => setStudioTab('comments')}>Comments</button>
                </div>
              )}
              {!focusMode && showChapterChars && selectedWorkObj && (
                <ChapterItemsPanel
                  title="Characters in this chapter"
                  items={novelNotes.characters || []}
                  selectedIds={selectedWorkObj.characters || []}
                  onToggle={(id) => {
                    const cur = selectedWorkObj.characters || [];
                    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
                    updateWork(selectedWork, { characters: next });
                  }}
                  onEdit={(id) => setNotebookEdit({ kind: 'characters', id })}
                  onManage={() => setStudioMode('notebook')}
                />
              )}
              {!focusMode && showChapterLocs && selectedWorkObj && (
                <ChapterItemsPanel
                  title="Places in this chapter"
                  items={novelNotes.locations || []}
                  selectedIds={selectedWorkObj.locations || []}
                  onToggle={(id) => {
                    const cur = selectedWorkObj.locations || [];
                    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
                    updateWork(selectedWork, { locations: next });
                  }}
                  onEdit={(id) => setNotebookEdit({ kind: 'locations', id })}
                  onManage={() => setStudioMode('notebook')}
                />
              )}
              {!focusMode && showChapterLore && selectedWorkObj && (
                <ChapterItemsPanel
                  title="Lore in this chapter"
                  items={novelNotes.lore || []}
                  selectedIds={selectedWorkObj.lore || []}
                  onToggle={(id) => {
                    const cur = selectedWorkObj.lore || [];
                    const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
                    updateWork(selectedWork, { lore: next });
                  }}
                  onEdit={(id) => setNotebookEdit({ kind: 'lore', id })}
                  onManage={() => setStudioMode('notebook')}
                />
              )}
              {!focusMode && studioTab === 'notes' && (
                <NotesPanel novelNotes={novelNotes} setNovelNotes={setNovelNotes} notesSubTab={notesSubTab} setNotesSubTab={setNotesSubTab} setModal={setModal} setNotebookEdit={setNotebookEdit} />
              )}
              {!focusMode && studioTab === 'planning' && (
                <PlanningPanel planning={planning} setPlanning={setPlanning} chapters={chapters} />
              )}
              {!focusMode && studioTab === 'goals' && (
                <GoalsPanel stats={stats} goals={data.goals || {}} setGoal={setGoal} totalWords={totalWords} works={works} />
              )}
              {!focusMode && studioTab === 'sprint' && (
                <SprintPanel works={works} selectedWork={selectedWork} updateWork={updateWork} showToast={showToast} />
              )}
              {!focusMode && studioTab === 'versions' && (
                <VersionsPanel work={selectedWorkObj} restoreVersion={restoreVersion} />
              )}
              {!focusMode && studioTab === 'comments' && (
                <CommentsPanel work={selectedWorkObj} addComment={addComment} toggleComment={toggleComment} deleteComment={deleteComment} />
              )}
            </div>
          ) : (
            <div className="empty">
              <h3>No chapter selected</h3>
              <p>Click “+ New chapter” on the left to create your first chapter. Chapters are saved automatically.</p>
              <button className="btn primary" onClick={newChapter}>+ New chapter</button>
            </div>
          )}
        </div>
        {renderModals()}
        {toast && <div className="toast">{toast}</div>}
        <FlowWidget stats={stats} goals={data.goals || {}} totalWords={totalWords} open={flowOpen} setOpen={setFlowOpen} />
      </div>
    );
  }

  // ---------- LIBRARY VIEW ----------
  return (
    <div className="app">
      <TopBar search={search} setSearch={setSearch} onNewWork={() => setModal({ type: 'newWork' })} onNewFolder={() => setModal({ type: 'newFolder' })} onNewChapter={() => {
        const f = selectedFolder ? folders.find(x => x.id === selectedFolder) : null;
        if (f && (f.kind === 'novel' || f.kind === 'series')) {
          setStudioNovel(selectedFolder); setView('studio'); setStudioMode('manuscript');
          setModal({ type: 'newWork', payload: { defaultFolderId: selectedFolder, defaultType: 'chapter' } });
        } else {
          setModal({ type: 'newFolder', payload: { defaultKind: 'novel' } });
        }
      }} theme={prefs.theme} setTheme={setTheme} help={() => setModal({ type: 'help' })} onInspire={() => setModal({ type: 'inspire' })} />
      <Sidebar
        selectedFolder={selectedFolder} setSelectedFolder={(v) => { setSelectedFolder(v); setSelectedWork(null); setView('library'); }}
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
              <div className="view-title">{selectedFolder ? folders.find(f => f.id === selectedFolder)?.name : 'All works'}</div>
              <div className="view-sub">{visibleWorks.length} {visibleWorks.length === 1 ? 'piece' : 'pieces'}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {selectedFolder && (folders.find(f => f.id === selectedFolder)?.kind === 'novel' || folders.find(f => f.id === selectedFolder)?.kind === 'series') && (
                <button className="btn" onClick={() => { setStudioNovel(selectedFolder); setView('studio'); setStudioMode('manuscript'); }}>Open studio</button>
              )}
              <button className="btn primary" onClick={() => setModal({ type: 'newWork' })}>+ New work</button>
            </div>
          </div>
          {!selectedFolder && folders.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div className="section-title">Folders</div>
              <div className="work-grid">
                {folders.filter(f => !f.parentId).map(f => (
                  <div key={f.id} className="work-card" onClick={() => { setSelectedFolder(f.id); setSelectedWork(null); }} style={{ cursor: 'pointer' }}>
                    <div className="type-badge">{(FOLDER_KINDS.find(k => k.id === f.kind) || FOLDER_KINDS[0]).icon} Folder</div>
                    <div className="title">{f.name}</div>
                    <div className="preview">{workCountInFolder(f.id)} pieces</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {visibleWorks.length === 0 ? (
            <div className="empty">
              <h3>Nothing here yet</h3>
              {folders.length === 0 ? (
                <>
                  <p>To write a novel with chapters: create a Novel folder, open it, then add chapters.</p>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button className="btn" onClick={() => setModal({ type: 'newFolder', payload: { defaultKind: 'novel' } })}>+ Novel folder</button>
                    <button className="btn" onClick={() => setModal({ type: 'help' })}>How to add chapters</button>
                  </div>
                </>
              ) : (
                <>
                  <p>Create your first piece, or try a different filter.</p>
                  <button className="btn primary" onClick={() => setModal({ type: 'newWork' })}>+ New work</button>
                </>
              )}
            </div>
          ) : (
            <div className="work-grid">
              {visibleWorks.map(w => {
                const t = TYPES.find(x => x.id === w.type) || TYPES[6];
                return (
                  <div key={w.id} className="work-card" onClick={() => setSelectedWork(w.id)}>
                    <div className="type-badge">{t.icon} {t.label}</div>
                    <div className="title">{w.title || 'Untitled'}</div>
                    <div className="preview">{(w.content || '').slice(0, 160) || 'No content yet…'}</div>
                    <div className="meta">
                      <span>📁 {folderName(w.folderId)}</span>
                      <span>· {countWords(w.content)} words</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {selectedWorkObj && (
            <div style={{ marginTop: 24 }}>
              <button className="btn sm" onClick={() => setSelectedWork(null)}>← Back to list</button>
              <div className="editor" style={{ marginTop: 12 }}>
                <input className="editor-title" value={selectedWorkObj.title} onChange={(e) => updateWork(selectedWork, { title: e.target.value })} placeholder="Untitled" />
                <div className="editor-toolbar">
                  <select value={selectedWorkObj.type} onChange={(e) => updateWork(selectedWork, { type: e.target.value })}>
                    {(selectedWorkObj.folderId && (folders.find(f => f.id === selectedWorkObj.folderId)?.kind === 'novel' || folders.find(f => f.id === selectedWorkObj.folderId)?.kind === 'series')
                      ? TYPES.filter(t => t.id !== 'novel' && t.id !== 'short' && t.id !== 'poem')
                      : TYPES.filter(t => t.id !== 'novel')).map(t => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
                  </select>
                  <select value={selectedWorkObj.folderId || ''} onChange={(e) => updateWork(selectedWork, { folderId: e.target.value || null })}>
                    <option value="">Unfiled</option>
                    {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {categories.map(c => {
                      const active = (selectedWorkObj.categories || []).includes(c.id);
                      return (
                        <span key={c.id} className={'cat-pill' + (active ? ' active' : '')} style={active ? { borderColor: c.color, color: c.color } : {}}
                              onClick={() => { const cur = selectedWorkObj.categories || []; const next = active ? cur.filter(x => x !== c.id) : [...cur, c.id]; updateWork(selectedWork, { categories: next }); }}>{c.name}</span>
                      );
                    })}
                  </div>
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                    <button className="btn sm danger" onClick={() => { if (confirm('Delete this work?')) deleteWork(selectedWork); }}>Delete</button>
                  </div>
                </div>
                <textarea className="editor-body" value={selectedWorkObj.content} onChange={(e) => updateWork(selectedWork, { content: e.target.value })} placeholder="Start writing…" />
                <div className="editor-footer">
                  <span>{countWords(selectedWorkObj.content)} words</span>
                  <span>saved</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {renderModals()}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

// ---------- Sub-components ----------
function TopBar({ search, setSearch, onNewWork, onNewFolder, onNewChapter, theme, setTheme, help, onInspire }) {
  return (
    <div className="topbar">
      <div className="brand">
        <div className="brand-mark">W</div>
        <div><div className="brand-name">W</div><div className="brand-sub">a quiet place to write</div></div>
      </div>
      <div className="search"><span className="icon">⌕</span>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search titles and words…" />
      </div>
      <div className="topbar-actions">
        <select value={theme} onChange={(e) => setTheme(e.target.value)} style={{ width: 120 }}>
          {THEMES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        {onNewChapter && <button className="btn primary" onClick={onNewChapter}>+ New chapter</button>}
        <button className="btn" onClick={onNewFolder}>+ Folder</button>
        <button className="btn primary" onClick={onNewWork}>+ Work</button>
        {help && <button className="btn" onClick={help} title="How to add chapters">?</button>}
        {onInspire && <button className="btn" onClick={onInspire} title="Writing prompts and ideas">Inspire</button>}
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
          <span className="icon">🌿</span><span style={{ flex: 1 }}>All works</span><span className="count">{total}</span>
        </div>
        <div className="section-title" style={{ marginTop: 10 }}>Folders</div>
        <FolderTree parentId={null} />
      </div>
      <div>
        <div className="section-title">Filter by type</div>
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} style={{ width: '100%' }}>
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
            <span key={c.id} className={'cat-pill' + (filterCat === c.id ? ' active' : '')} style={filterCat === c.id ? { borderColor: c.color, color: c.color } : {}}
                  onClick={() => setFilterCat(filterCat === c.id ? null : c.id)}
                  onContextMenu={(e) => { e.preventDefault(); if (confirm('Delete category "' + c.name + '"?')) onDeleteCategory(c.id); }}
                  title="Click to filter, right-click to delete">
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: c.color, display: 'inline-block' }} /> {c.name}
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
  const selectedFolderObj = folders.find(f => f.id === folderId);
  const novelFolder = !!selectedFolderObj && (selectedFolderObj.kind === 'novel' || selectedFolderObj.kind === 'series');
  const typeOptions = novelFolder
    ? TYPES.filter(t => t.id !== 'novel' && t.id !== 'short' && t.id !== 'poem')
    : TYPES.filter(t => t.id !== 'novel');
  React.useEffect(() => {
    if (!typeOptions.some(t => t.id === type)) setType(typeOptions[0]?.id || 'note');
  }, [folderId]);
  return (
    <div>
      <label>Title</label>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="My new work" autoFocus />
      <label style={{ marginTop: 8 }}>Type</label>
      <select value={type} onChange={(e) => setType(e.target.value)}>
        {typeOptions.map(t => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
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
                <span key={c.id} className={'cat-pill' + (active ? ' active' : '')} style={active ? { borderColor: c.color, color: c.color } : {}}
                      onClick={() => setCats(active ? cats.filter(x => x !== c.id) : [...cats, c.id])}>{c.name}</span>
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

function NewFolderForm({ folders, onCreate, onClose, defaultKind }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState(defaultKind || 'general');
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

function SimpleNoteForm({ placeholder, onSave, onClose, initialName, initialDesc }) {
  const [name, setName] = useState(initialName || '');
  const [desc, setDesc] = useState(initialDesc || '');
  return (
    <div>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} autoFocus style={{ width: '100%', fontSize: 18, fontWeight: 700, marginBottom: 8 }} />
      <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={8} placeholder="Write notes…" style={{ width: '100%' }} />
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!name.trim()} onClick={() => onSave(name.trim(), desc)}>Save</button>
      </div>
    </div>
  );
}

function NotebookItemEditor({ kind, id, novelNotes, setNovelNotes, onClose, showToast }) {
  const placeholders = { characters: 'Character name', locations: 'Location name', lore: 'Title', notes: 'Note title', facts: 'Fact (e.g. Eye color)', motifs: 'Motif or symbol' };
  const items = novelNotes[kind] || [];
  const existing = id ? items.find(x => x.id === id) : null;
  const [name, setName] = useState(existing?.name || '');
  const [desc, setDesc] = useState(existing?.desc || '');
  useEffect(() => {
    const e = id ? (novelNotes[kind] || []).find(x => x.id === id) : null;
    setName(e?.name || '');
    setDesc(e?.desc || '');
  }, [id, kind]);
  const save = () => {
    if (!name.trim()) return;
    if (id) {
      setNovelNotes({ [kind]: (novelNotes[kind] || []).map(x => x.id === id ? { ...x, name: name.trim(), desc } : x) });
      showToast('Saved');
    } else {
      const item = { id: uid(), name: name.trim(), desc };
      if (kind === 'notes') item.createdAt = Date.now();
      setNovelNotes({ [kind]: [...(novelNotes[kind] || []), item] });
      showToast('Added');
    }
    onClose();
  };
  return (
    <div className="editor" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div><button className="btn sm" onClick={onClose}>← Back</button></div>
      <input className="editor-title" value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholders[kind] || 'Title'} autoFocus />
      <textarea className="editor-body" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Write notes…" />
      <div className="editor-footer">
        <span>{countWords(desc)} words</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!name.trim()} onClick={save}>Save</button>
        </div>
      </div>
    </div>
  );
}

function ThroughlineForm({ onCreate, onClose }) {
  const [label, setLabel] = useState('');
  return (
    <div>
      <label>Throughline name</label>
      <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Main plot, Subplot A" autoFocus />
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!label.trim()} onClick={() => onCreate(label.trim())}>Add</button>
      </div>
    </div>
  );
}

function ChapterItemsPanel({ title, items, selectedIds, onToggle, onEdit, onManage }) {
  return (
    <div style={{ marginTop: 10, padding: 12, background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong>{title}</strong>
        <button className="btn sm" onClick={onManage}>Manage in notebook</button>
      </div>
      {items.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13 }}>None yet. Add them in the Notebook.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map(c => {
          const inChapter = selectedIds.includes(c.id);
          return (
            <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', padding: '4px 0' }}>
              <input type="checkbox" checked={inChapter} onChange={() => onToggle(c.id)} />
              <span>{c.name}</span>
            </label>
          );
        })}
      </div>
      {items.some(c => selectedIds.includes(c.id)) && (
        <div style={{ marginTop: 10, padding: 10, background: 'var(--bg-2)', borderRadius: 8, border: '1px solid var(--border-soft)' }}>
          <strong style={{ fontSize: 13 }}>In this chapter</strong>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
            {items.filter(c => selectedIds.includes(c.id)).map(c => (
              <div key={c.id} style={{ padding: 8, borderRadius: 8, border: '1px solid var(--border-soft)', background: 'var(--panel)' }}>
                <strong>{c.name}</strong>
                {c.desc && (
                  <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4, whiteSpace: 'pre-wrap' }}>
                    {c.desc}
                  </div>
                )}
                <div style={{ marginTop: 4 }}>
                  <button className="btn sm" onClick={() => onEdit(c.id)}>Edit note</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function NotesPanel({ novelNotes, setNovelNotes, notesSubTab, setNotesSubTab, setModal, setNotebookEdit }) {
  const chars = novelNotes.characters || [];
  const locs = novelNotes.locations || [];
  const lore = novelNotes.lore || [];
  return (
    <div style={{ marginTop: 12, padding: 12, background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        <button className={'btn sm' + (notesSubTab === 'characters' ? ' primary' : '')} onClick={() => setNotesSubTab('characters')}>Characters ({chars.length})</button>
        <button className={'btn sm' + (notesSubTab === 'locations' ? ' primary' : '')} onClick={() => setNotesSubTab('locations')}>Locations ({locs.length})</button>
        <button className={'btn sm' + (notesSubTab === 'lore' ? ' primary' : '')} onClick={() => setNotesSubTab('lore')}>Lore ({lore.length})</button>
        <div style={{ marginLeft: 'auto' }}>
          {notesSubTab === 'characters' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'characters', id: null })}>+ Character</button>}
          {notesSubTab === 'locations' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'locations', id: null })}>+ Location</button>}
          {notesSubTab === 'lore' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'lore', id: null })}>+ Note</button>}
        </div>
      </div>
      <div style={{ maxHeight: 260, overflowY: 'auto' }}>
        {notesSubTab === 'characters' && chars.map(c => (
          <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
            <strong>{c.name}</strong><div style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.desc}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
              <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'characters', id: c.id })}>Edit</button>
              <button className="btn sm danger" onClick={() => { setNovelNotes({ characters: chars.filter(x => x.id !== c.id) }); setData(d => ({ ...d, works: d.works.map(w => ({ ...w, characters: (w.characters || []).filter(id => id !== c.id) })) })); }}>Delete</button>
            </div>
          </div>
        ))}
        {notesSubTab === 'locations' && locs.map(c => (
          <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
            <strong>{c.name}</strong><div style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.desc}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
              <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'locations', id: c.id })}>Edit</button>
              <button className="btn sm danger" onClick={() => { setNovelNotes({ locations: locs.filter(x => x.id !== c.id) }); setData(d => { return { ...d, works: d.works.map(w => { return { ...w, locations: (w.locations || []).filter(id => id !== c.id) }; }) }; }); }}>Delete</button>
            </div>
          </div>
        ))}
        {notesSubTab === 'lore' && lore.map(c => (
          <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
            <strong>{c.name}</strong><div style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.desc}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
              <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'lore', id: c.id })}>Edit</button>
              <button className="btn sm danger" onClick={() => { setNovelNotes({ lore: lore.filter(x => x.id !== c.id) }); setData(d => { return { ...d, works: d.works.map(w => { return { ...w, lore: (w.lore || []).filter(id => id !== c.id) }; }) }; }); }}>Delete</button>
            </div>
          </div>
        ))}
        {((notesSubTab === 'characters' && chars.length === 0) || (notesSubTab === 'locations' && locs.length === 0) || (notesSubTab === 'lore' && lore.length === 0)) && (
          <div style={{ color: 'var(--muted)', fontSize: 13, padding: 8 }}>None yet.</div>
        )}
      </div>
    </div>
  );
}

function NotebookView({ novelNotes, setNovelNotes, setModal, chapters, setNotebookEdit }) {
  const [sub, setSub] = useState('characters');
  const chars = novelNotes.characters || [];
  const locs = novelNotes.locations || [];
  const lore = novelNotes.lore || [];
  const notes = novelNotes.notes || [];
  const facts = novelNotes.facts || [];
  const motifs = novelNotes.motifs || [];
  const themeStatement = novelNotes.themeStatement || '';
  const updateNote = (id, patch) => setNovelNotes({ notes: notes.map(n => n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n) });
  const updateTheme = (val) => setNovelNotes({ themeStatement: val });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className={'btn sm' + (sub === 'characters' ? ' primary' : '')} onClick={() => setSub('characters')}>Characters ({chars.length})</button>
        <button className={'btn sm' + (sub === 'locations' ? ' primary' : '')} onClick={() => setSub('locations')}>Locations ({locs.length})</button>
        <button className={'btn sm' + (sub === 'lore' ? ' primary' : '')} onClick={() => setSub('lore')}>Lore ({lore.length})</button>
        <button className={'btn sm' + (sub === 'notes' ? ' primary' : '')} onClick={() => setSub('notes')}>Notes ({notes.length})</button>
        <button className={'btn sm' + (sub === 'facts' ? ' primary' : '')} onClick={() => setSub('facts')}>Facts ({facts.length})</button>
        <button className={'btn sm' + (sub === 'theme' ? ' primary' : '')} onClick={() => setSub('theme')}>Theme ({motifs.length})</button>
        <button className={'btn sm' + (sub === 'cast' ? ' primary' : '')} onClick={() => setSub('cast')}>Cast</button>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {sub === 'characters' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'characters', id: null })}>+ Character</button>}
          {sub === 'locations' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'locations', id: null })}>+ Location</button>}
          {sub === 'lore' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'lore', id: null })}>+ Lore</button>}
          {sub === 'notes' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'notes', id: null })}>+ Note</button>}
          {sub === 'facts' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'facts', id: null })}>+ Fact</button>}
          {sub === 'theme' && <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'motifs', id: null })}>+ Motif</button>}
        </div>
      </div>

      {sub === 'characters' && (
        <div style={{ background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)', padding: 12 }}>
          {chars.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13 }}>No characters yet. Click “+ Character”.</div>}
          {chars.map(c => (
            <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
              <strong>{c.name}</strong>
              <div style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.desc}</div>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'characters', id: c.id })}>Edit</button>
                <button className="btn sm danger" onClick={() => { setNovelNotes({ characters: chars.filter(x => x.id !== c.id) }); setData(d => ({ ...d, works: d.works.map(w => ({ ...w, characters: (w.characters || []).filter(id => id !== c.id) })) })); }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {sub === 'locations' && (
        <div style={{ background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)', padding: 12 }}>
          {locs.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13 }}>No locations yet. Click “+ Location”.</div>}
          {locs.map(c => (
            <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
              <strong>{c.name}</strong>
              <div style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.desc}</div>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'locations', id: c.id })}>Edit</button>
                <button className="btn sm danger" onClick={() => { setNovelNotes({ locations: locs.filter(x => x.id !== c.id) }); setData(d => { return { ...d, works: d.works.map(w => { return { ...w, locations: (w.locations || []).filter(id => id !== c.id) }; }) }; }); }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {sub === 'lore' && (
        <div style={{ background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)', padding: 12 }}>
          {lore.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13 }}>No lore notes yet. Click “+ Lore”.</div>}
          {lore.map(c => (
            <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
              <strong>{c.name}</strong>
              <div style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.desc}</div>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'lore', id: c.id })}>Edit</button>
                <button className="btn sm danger" onClick={() => { setNovelNotes({ lore: lore.filter(x => x.id !== c.id) }); setData(d => { return { ...d, works: d.works.map(w => { return { ...w, lore: (w.lore || []).filter(id => id !== c.id) }; }) }; }); }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {sub === 'notes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notes.length === 0 && (
            <div style={{ color: 'var(--muted)', fontSize: 13, padding: 8 }}>No free-form notes yet. Click “+ Note”.</div>
          )}
          {notes.map(n => (
            <div key={n.id} style={{ background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)', padding: 12 }}>
              <input
                value={n.name}
                onChange={(e) => updateNote(n.id, { name: e.target.value })}
                style={{ width: '100%', fontWeight: 600, background: 'transparent', border: 'none', color: 'var(--text)', fontSize: 15, outline: 'none', marginBottom: 6 }}
                placeholder="Title"
              />
              <textarea
                value={n.desc}
                onChange={(e) => updateNote(n.id, { desc: e.target.value })}
                rows={4}
                style={{ width: '100%', background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, padding: 8, color: 'var(--text)', fontSize: 13, resize: 'vertical' }}
                placeholder="Write your note…"
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                <span style={{ color: 'var(--muted)', fontSize: 11 }}>{n.updatedAt ? new Date(n.updatedAt).toLocaleString() : ''}</span>
                <button className="btn sm danger" onClick={() => setNovelNotes({ notes: notes.filter(x => x.id !== n.id) })}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {sub === 'facts' && (
        <div style={{ background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)', padding: 12 }}>
          {facts.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13 }}>No facts yet. Click “+ Fact”.</div>}
          {facts.map(c => (
            <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
              <strong>{c.name}</strong>
              <div style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.desc}</div>
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'facts', id: c.id })}>Edit</button>
                <button className="btn sm danger" onClick={() => setNovelNotes({ facts: facts.filter(x => x.id !== c.id) })}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {sub === 'theme' && (
        <div style={{ background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <label>Theme statement</label>
            <textarea value={themeStatement} onChange={(e) => updateTheme(e.target.value)} rows={3} style={{ width: '100%' }} placeholder="What is this novel really about?" />
          </div>
          <div>
            <strong>Motifs & symbols</strong>
            {motifs.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13 }}>No motifs yet. Click “+ Motif”.</div>}
            {motifs.map(c => (
              <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
                <strong>{c.name}</strong>
                <div style={{ color: 'var(--muted)', fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.desc}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  <button className="btn sm" onClick={() => setNotebookEdit({ kind: 'motifs', id: c.id })}>Edit</button>
                  <button className="btn sm danger" onClick={() => setNovelNotes({ motifs: motifs.filter(x => x.id !== c.id) })}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'cast' && (
        <div style={{ background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)', padding: 12 }}>
          {chars.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13 }}>No characters yet.</div>}
          {chars.map(c => {
            const present = (chapters || []).filter(ch => (ch.characters || []).includes(c.id));
            return (
              <div key={c.id} style={{ padding: 8, borderBottom: '1px solid var(--border-soft)' }}>
                <strong>{c.name}</strong>
                <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>
                  Appears in {present.length} chapter{present.length === 1 ? '' : 's'}: {present.map(p => p.title).join(', ') || '—'}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PlanningPanel({ planning, setPlanning, chapters }) {
  const rows = planning.rows || [];
  const cells = planning.cells || {};
  const updateCell = (rid, cid, val) => {
    const next = { ...cells };
    if (!next[rid]) next[rid] = {};
    next[rid][cid] = val;
    setPlanning({ cells: next });
  };
  const moveRow = (i, dir) => {
    const next = [...rows];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setPlanning({ rows: next });
  };
  const deleteRow = (rid) => setPlanning({ rows: rows.filter(r => r.id !== rid) });
  return (
    <div style={{ marginTop: 12, padding: 12, background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)', overflowX: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong>Planning grid</strong>
        <button className="btn sm" onClick={() => {}}>+ Throughline</button>
      </div>
      {rows.length === 0 ? (
        <div style={{ color: 'var(--muted)', fontSize: 13 }}>Add a throughline to start. <button className="btn sm" onClick={() => setPlanning({ rows: [...rows, { id: uid(), label: 'New thread' }] })}>+ Throughline</button></div>
      ) : (
        <table style={{ borderCollapse: 'collapse', minWidth: 400 }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', padding: 6, borderBottom: '1px solid var(--border)' }}>Thread</th>
              {chapters.map(c => <th key={c.id} style={{ padding: 6, borderBottom: '1px solid var(--border)', fontSize: 12, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td style={{ padding: 6, borderRight: '1px solid var(--border-soft)', whiteSpace: 'nowrap' }}>
                  <input value={r.label} onChange={(e) => setPlanning({ rows: rows.map(x => x.id === r.id ? { ...x, label: e.target.value } : x) })} style={{ width: 120 }} />
                  <button className="btn sm" onClick={() => moveRow(i, -1)}>↑</button>
                  <button className="btn sm" onClick={() => moveRow(i, 1)}>↓</button>
                  <button className="btn sm danger" onClick={() => deleteRow(r.id)}>×</button>
                </td>
                {chapters.map(c => (
                  <td key={c.id} style={{ padding: 4 }}>
                    <input value={(cells[r.id] || {})[c.id] || ''} onChange={(e) => updateCell(r.id, c.id, e.target.value)} style={{ width: 100, fontSize: 12 }} placeholder="…" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div style={{ marginTop: 8 }}>
        <button className="btn sm" onClick={() => setPlanning({ rows: [...rows, { id: uid(), label: 'New thread' }] })}>+ Throughline</button>
      </div>
    </div>
  );
}

function GoalsPanel({ stats, goals, setGoal, totalWords, works }) {
  const dailyGoal = goals.daily || 0;
  const monthlyGoal = goals.monthly || 0;
  const projectWords = goals.projectWords || 0;
  const deadline = goals.deadline || '';
  const todayWords = stats.todayWords || 0;
  const pct = dailyGoal > 0 ? Math.min(100, Math.round((todayWords / dailyGoal) * 100)) : 0;
  const history = stats.history || {};
  const last30 = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (29 - i));
    const k = d.toISOString().slice(0, 10);
    return { k, v: history[k] || 0 };
  });
  const maxV = Math.max(1, ...last30.map(x => x.v));
  const weekWords = last30.slice(-7).reduce((s, x) => s + x.v, 0);
  const monthWords = last30.reduce((s, x) => s + x.v, 0);
  return (
    <div style={{ marginTop: 12, padding: 12, background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label>Daily word goal</label>
          <input type="number" value={dailyGoal} onChange={(e) => setGoal({ daily: +e.target.value })} />
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Today: {todayWords} / {dailyGoal || '—'} ({pct}%)</div>
          <div style={{ height: 6, background: 'var(--panel-2)', borderRadius: 3, marginTop: 4, overflow: 'hidden' }}>
            <div style={{ width: pct + '%', height: '100%', background: 'var(--accent)' }} />
          </div>
        </div>
        <div>
          <label>Monthly word goal</label>
          <input type="number" value={monthlyGoal} onChange={(e) => setGoal({ monthly: +e.target.value })} />
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>This month: {monthWords} / {monthlyGoal || '—'}</div>
        </div>
        <div>
          <label>Project word goal</label>
          <input type="number" value={projectWords} onChange={(e) => setGoal({ projectWords: +e.target.value })} />
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Total: {totalWords} / {projectWords || '—'}</div>
        </div>
        <div>
          <label>Project deadline</label>
          <input type="date" value={deadline} onChange={(e) => setGoal({ deadline: e.target.value })} />
        </div>
      </div>
      <div style={{ marginTop: 12 }}>
        <strong>Streaks</strong>
        <div style={{ fontSize: 13, color: 'var(--muted)' }}>Current: {stats.streak || 0} days · Longest: {stats.longestStreak || 0} days</div>
      </div>
      <div style={{ marginTop: 12 }}>
        <strong>Last 30 days</strong>
        <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: 60, marginTop: 4 }}>
          {last30.map(x => (
            <div key={x.k} title={x.k + ': ' + x.v} style={{ flex: 1, height: Math.max(2, (x.v / maxV) * 60), background: x.v > 0 ? 'var(--accent)' : 'var(--panel-2)', borderRadius: 2 }} />
          ))}
        </div>
      </div>
      <div style={{ marginTop: 12, fontSize: 13, color: 'var(--muted)' }}>
        Week: {weekWords} words · Month: {monthWords} words · Year total words: {totalWords}
      </div>
    </div>
  );
}

function SprintPanel({ works, selectedWork, updateWork, showToast }) {
  const [minutes, setMinutes] = useState(15);
  const [wordGoal, setWordGoal] = useState(0);
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [startWords, setStartWords] = useState(0);
  const [startTotal, setStartTotal] = useState(0);
  const intervalRef = useRef(null);
  useEffect(() => () => clearInterval(intervalRef.current), []);
  const start = () => {
    const w = works.find(x => x.id === selectedWork);
    setStartWords(w ? countWords(w.content) : 0);
    setStartTotal(works.reduce((s, x) => s + countWords(x.content), 0));
    setRemaining(minutes * 60);
    setRunning(true);
    intervalRef.current = setInterval(() => {
      setRemaining(r => {
        if (r <= 1) { clearInterval(intervalRef.current); setRunning(false); showToast('Sprint finished!'); return 0; }
        return r - 1;
      });
    }, 1000);
  };
  const stop = () => { clearInterval(intervalRef.current); setRunning(false); };
  const w = works.find(x => x.id === selectedWork);
  const nowWords = w ? countWords(w.content) : 0;
  const written = nowWords - startWords;
  const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss = String(remaining % 60).padStart(2, '0');
  return (
    <div style={{ marginTop: 12, padding: 12, background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <label>Minutes</label>
        <input type="number" value={minutes} onChange={(e) => setMinutes(+e.target.value)} disabled={running} style={{ width: 60 }} />
        <label>Word goal (optional)</label>
        <input type="number" value={wordGoal} onChange={(e) => setWordGoal(+e.target.value)} disabled={running} style={{ width: 80 }} />
        {!running ? <button className="btn primary" onClick={start}>Start sprint</button> : <button className="btn danger" onClick={stop}>Stop</button>}
      </div>
      {running && (
        <div style={{ marginTop: 12, textAlign: 'center' }}>
          <div style={{ fontSize: 32, fontWeight: 700 }}>{mm}:{ss}</div>
          <div style={{ color: 'var(--muted)' }}>Words this sprint: {written}{wordGoal ? ' / ' + wordGoal : ''}</div>
        </div>
      )}
      {!running && remaining === 0 && startWords !== 0 && (
        <div style={{ marginTop: 8, color: 'var(--muted)' }}>Last sprint: {written} words.</div>
      )}
    </div>
  );
}

function VersionsPanel({ work, restoreVersion }) {
  const versions = work?.versions || [];
  return (
    <div style={{ marginTop: 12, padding: 12, background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
      <strong>Version history</strong>
      {versions.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4 }}>No saved versions yet.</div>}
      <div style={{ maxHeight: 200, overflowY: 'auto', marginTop: 8 }}>
        {versions.map(v => (
          <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', padding: 6, borderBottom: '1px solid var(--border-soft)', fontSize: 13 }}>
            <span>{new Date(v.createdAt).toLocaleString()} · {v.wordCount} words</span>
            <button className="btn sm" onClick={() => restoreVersion(work.id, v.id)}>Restore</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function CommentsPanel({ work, addComment, toggleComment, deleteComment }) {
  const [text, setText] = useState('');
  const comments = work?.comments || [];
  return (
    <div style={{ marginTop: 12, padding: 12, background: 'var(--panel)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
      <strong>Comments</strong>
      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment…" style={{ flex: 1 }} />
        <button className="btn sm primary" onClick={() => { if (text.trim()) { addComment(work.id, text.trim()); setText(''); } }}>Add</button>
      </div>
      <div style={{ maxHeight: 200, overflowY: 'auto', marginTop: 8 }}>
        {comments.map(c => (
          <div key={c.id} style={{ padding: 6, borderBottom: '1px solid var(--border-soft)', opacity: c.resolved ? 0.5 : 1 }}>
            <div style={{ fontSize: 13 }}>{c.text}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
              <button className="btn sm" onClick={() => toggleComment(work.id, c.id)}>{c.resolved ? 'Unresolve' : 'Resolve'}</button>
              <button className="btn sm danger" onClick={() => deleteComment(work.id, c.id)}>Delete</button>
            </div>
          </div>
        ))}
        {comments.length === 0 && <div style={{ color: 'var(--muted)', fontSize: 13, marginTop: 4 }}>No comments.</div>}
      </div>
    </div>
  );
}

function FlowWidget({ stats, goals, totalWords, open, setOpen }) {
  return (
    <div style={{ position: 'fixed', bottom: 16, right: 16, zIndex: 40 }}>
      {!open && <button className="btn primary" onClick={() => setOpen(true)}>Flow</button>}
      {open && (
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 12, padding: 12, width: 260, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Flow</strong>
            <button className="btn sm" onClick={() => setOpen(false)}>×</button>
          </div>
          <div style={{ fontSize: 13, marginTop: 6 }}>Today: {stats.todayWords || 0} / {goals.daily || '—'}</div>
          <div style={{ fontSize: 13 }}>Streak: {stats.streak || 0} days</div>
          <div style={{ fontSize: 13 }}>Total: {totalWords} words</div>
          <div style={{ fontSize: 13 }}>Project goal: {goals.projectWords || '—'}</div>
        </div>
      )}
    </div>
  );
}


function InspirePanel() {
  const prompts = [
    "A stranger arrives carrying a letter addressed to no one.",
    "What if the hero's greatest strength becomes their fatal flaw?",
    "Your protagonist must solve a problem without speaking.",
    "An obstacle: a locked door, a missing key, and a ticking clock.",
    "A character's secret is revealed by an old photograph.",
    "The villain believes they are saving the world.",
    "Write a scene that changes everything in one sentence.",
    "What if the mentor has been lying all along?",
    "A flaw: your hero cannot ask for help.",
    "The setting itself is hostile to the characters.",
    "A promise made in childhood returns to haunt someone.",
    "Two characters want the same thing for opposite reasons.",
    "The truth is worse than the lie.",
    "A small kindness has enormous consequences.",
    "The hero must choose between love and duty.",
  ];
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * prompts.length));
  const [cat, setCat] = useState('prompt');
  const cats = ['prompt', 'whatif', 'obstacle', 'flaw'];
  const text = (cat === 'prompt') ? prompts[idx]
    : cat === 'whatif' ? 'What if ' + prompts[idx].toLowerCase()
    : cat === 'obstacle' ? 'Obstacle: ' + prompts[idx]
    : 'Character flaw idea: ' + prompts[idx];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {cats.map(c => (
          <button key={c} className={'btn sm' + (cat === c ? ' primary' : '')} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>
      <div style={{ padding: 12, background: 'var(--bg-2)', borderRadius: 8, fontSize: 14, lineHeight: 1.6 }}>{text}</div>
      <button className="btn primary" onClick={() => setIdx(Math.floor(Math.random() * prompts.length))}>New idea</button>
    </div>
  );
}
