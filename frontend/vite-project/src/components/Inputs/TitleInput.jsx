import React, { useState } from 'react';
import { LuPencil, LuCheck } from 'react-icons/lu';

const TitleInput = ({ title, setTitle }) => {
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      {editing ? (
        <input autoFocus className="input py-1 font-semibold max-w-xs" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} onBlur={() => setEditing(false)} onKeyDown={(e) => { if (e.key === 'Enter') setEditing(false); }} aria-label="Resume title" />
      ) : (
        <h2 className="text-sm sm:text-base font-semibold text-fg truncate">{title || 'Untitled resume'}</h2>
      )}
      <button type="button" className="btn-ghost p-1.5" onClick={() => setEditing(!editing)} aria-label={editing ? 'Done editing title' : 'Rename'}>{editing ? <LuCheck /> : <LuPencil />}</button>
    </div>
  );
};

export default TitleInput;
