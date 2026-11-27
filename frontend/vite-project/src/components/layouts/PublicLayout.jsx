import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from './Navbar';
import Logo from './Logo';

const PublicLayout = ({ children }) => (
  <div className="min-h-screen flex flex-col bg-bg">
    <Navbar />
    <main className="flex-1">{children}</main>
    <footer className="border-t border-line">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid gap-8 sm:grid-cols-4 text-sm">
        <div className="sm:col-span-2">
          <Logo />
          <p className="text-muted mt-3 max-w-sm">Your AI-powered career companion — build better resumes, understand job compatibility, and manage your search in one place.</p>
        </div>
        <div className="space-y-2">
          <p className="font-semibold text-fg">Product</p>
          <Link to="/features" className="block text-muted hover:text-fg">Features</Link>
          <Link to="/signup" className="block text-muted hover:text-fg">Create account</Link>
        </div>
        <div className="space-y-2">
          <p className="font-semibold text-fg">Company</p>
          <Link to="/about" className="block text-muted hover:text-fg">About</Link>
          <Link to="/contact" className="block text-muted hover:text-fg">Contact</Link>
          <Link to="/privacy" className="block text-muted hover:text-fg">Privacy</Link>
          <Link to="/terms" className="block text-muted hover:text-fg">Terms</Link>
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-8 text-xs text-subtle">© {new Date().getFullYear()} CVibe</div>
    </footer>
  </div>
);

export default PublicLayout;
