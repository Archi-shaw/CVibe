import React, { useState } from 'react';
import { LuSparkles, LuWandSparkles, LuFileText, LuPenLine } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import { PageHeader, Callout } from '../../components/ui';
import Tabs from '../../components/Tabs';
import BulletGenerator from '../../components/AI/BulletGenerator';
import ExperienceFraming from '../../components/AI/ExperienceFraming';
import SummaryGenerator from '../../components/AI/SummaryGenerator';
import RewriteAssistant from '../../components/AI/RewriteAssistant';

const WritingAssistant = () => {
  const [tab, setTab] = useState('Bullet points');
  return (
    <DashboardLayout>
      <PageHeader title="AI Writing Assistant" description="Turn rough descriptions into strong, factual resume content. Everything is editable, and nothing is invented." />
      <div className="max-w-3xl space-y-4">
        <Callout tone="ai" title="Truthful by design">The assistant only uses the facts you type. When a number would help but you didn't give one, it asks rather than guessing — and any number that doesn't appear in your input is flagged for you to verify.</Callout>
        <Tabs tabs={[{ label: 'Bullet points', icon: <LuSparkles /> }, { label: 'Professional summary', icon: <LuFileText /> }, { label: 'Rewrite & polish', icon: <LuPenLine /> }, { label: 'Career breaks & side projects', icon: <LuWandSparkles /> }]} activeTab={tab} setActiveTab={setTab} />
        <div className="card p-5">
          {tab === 'Bullet points' && <BulletGenerator />}
          {tab === 'Professional summary' && <SummaryGenerator />}
          {tab === 'Rewrite & polish' && <RewriteAssistant />}
          {tab === 'Career breaks & side projects' && <ExperienceFraming />}
        </div>
        <p className="text-xs text-subtle">Tip: inside the resume editor, use the ✨ button next to any bullet to improve it in place.</p>
      </div>
    </DashboardLayout>
  );
};

export default WritingAssistant;
