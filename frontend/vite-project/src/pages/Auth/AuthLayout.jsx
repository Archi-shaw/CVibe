import React from 'react';
import { LuCircleCheck } from 'react-icons/lu';
import Logo from '../../components/layouts/Logo';

const POINTS = ['Explainable job compatibility reports', 'Transparent resume scoring with fixes', 'Factual AI writing — no invented achievements', 'Versioned resumes linked to every application'];

const AuthLayout = ({ title, subtitle, children }) => (
  <div className="min-h-screen grid lg:grid-cols-2 bg-bg">
    <div className="flex flex-col px-6 sm:px-12 py-8">
      <Logo />
      <div className="flex-1 flex items-center">
        <div className="w-full max-w-sm mx-auto py-10">
          <h1 className="text-2xl font-bold">{title}</h1>
          {subtitle && <p className="text-sm text-muted mt-1.5 mb-6">{subtitle}</p>}
          {children}
        </div>
      </div>
    </div>
    <div className="hidden lg:flex flex-col justify-center px-16 bg-primary text-white">
      <h2 className="text-3xl font-bold max-w-md leading-tight">Your AI-powered career companion.</h2>
      <ul className="mt-8 space-y-3">{POINTS.map((p) => <li key={p} className="flex items-center gap-2.5 text-white/90"><LuCircleCheck /> {p}</li>)}</ul>
    </div>
  </div>
);

export default AuthLayout;
