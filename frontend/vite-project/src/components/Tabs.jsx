import React from 'react';

const Tabs = ({ tabs, activeTab, setActiveTab, className = '' }) => (
  <div role="tablist" className={`flex gap-1 border-b border-line text-sm overflow-x-auto overflow-y-hidden custom-scrollbar ${className}`}>
    {tabs.map((tab) => {
      const active = activeTab === tab.label;
      return (
        <button key={tab.label} role="tab" aria-selected={active} type="button" onClick={() => setActiveTab(tab.label)}
          className={`relative inline-flex items-center gap-1.5 py-2.5 px-3 font-medium transition-colors -mb-px border-b-2 whitespace-nowrap cursor-pointer ${active ? 'border-primary text-fg' : 'border-transparent text-muted hover:text-fg'}`}>
          {tab.icon}{tab.label}
          {tab.count != null && <span className="chip bg-surface-2 text-muted">{tab.count}</span>}
        </button>
      );
    })}
  </div>
);

export default Tabs;
